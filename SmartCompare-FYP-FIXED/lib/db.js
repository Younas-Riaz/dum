// Database layer: real relational tables (see schema.js) on
//   PostgreSQL  - when DATABASE_URL / POSTGRES_URL is set (Vercel Postgres / Neon / Supabase)   -> persistent
//   SQLite file - local development without DATABASE_URL (.data/smartcompare.sqlite)            -> persistent
//   SQLite RAM  - Vercel without DATABASE_URL (demo mode) and the test-suite                    -> resets on cold start
// Every route talks to the small Store API below (list/get/insert/update/remove/...), all SQL lives in this file.
import fs from 'node:fs';
import path from 'node:path';
import { TABLES, COLLECTIONS, TABLE_ORDER, ddl, SCHEMA_VERSION } from './schema.js';
import { seedBasics } from './seed.js';
import { now, isDuplicate } from './util.js';

export { isDuplicate };
const URL_KEYS = ['DATABASE_URL', 'POSTGRES_URL', 'POSTGRES_PRISMA_URL', 'NEON_DATABASE_URL', 'POSTGRES_URL_NON_POOLING'];
export const dbUrl = () => { for (const k of URL_KEYS) if (process.env[k]) return process.env[k]; return ''; };

// ───────────────────────── drivers ─────────────────────────
async function pgDriver(url) {
  const { default: pg } = await import('pg');
  pg.types.setTypeParser(20, (v) => parseInt(v, 10));      // bigint  -> number
  pg.types.setTypeParser(1700, (v) => parseFloat(v));      // numeric -> number
  const local = /localhost|127\.0\.0\.1/.test(url);
  const pool = new pg.Pool({
    connectionString: url.replace(/([?&])sslmode=[^&]*&?/g, '$1').replace(/[?&]$/, ''),
    ssl: local ? false : { rejectUnauthorized: false }, max: 3, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 8_000,
  });
  pool.on('error', (e) => console.error('pg pool error:', e.message));         // an idle-client error must never crash the function
  return {
    dialect: 'pg', query: (sql, p) => pool.query(sql, p),
    async tx(fn) {
      const c = await pool.connect();
      try { await c.query('BEGIN'); const r = await fn((s, p) => c.query(s, p)); await c.query('COMMIT'); return r; }
      catch (e) { try { await c.query('ROLLBACK'); } catch { /* ignore */ } throw e; }
      finally { c.release(); }
    },
  };
}

async function sqliteDriver(file) {
  let DatabaseSync;
  try { ({ DatabaseSync } = await import('node:sqlite')); }
  catch { throw new Error('This Node.js version has no built-in SQLite (needs Node 22.5+). Set DATABASE_URL to use PostgreSQL instead.'); }
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA foreign_keys = ON;');
  if (file !== ':memory:') db.exec('PRAGMA journal_mode = WAL;');
  const conv = (p = []) => p.map((v) => (v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : v));
  const query = async (sql, params) => {
    // Keep numbered parameters stable even when SQL references them out of order.
    // node:sqlite requires named bindings for numbered PostgreSQL-style placeholders.
    const s = sql.replace(/\$(\d+)/g, '$p$1');
    const st = db.prepare(s);
    const values = conv(params);
    const bindings = Object.fromEntries(values.map((v, i) => [`$p${i + 1}`, v]));
    if (/^\s*(SELECT|WITH|PRAGMA)/i.test(s) || /\bRETURNING\b/i.test(s)) { const rows = st.all(bindings); return { rows, rowCount: rows.length }; }
    return { rows: [], rowCount: Number(st.run(bindings).changes) };
  };
  let lock = Promise.resolve();
  return {
    dialect: 'sqlite', file, query,
    tx(fn) {                                                         // serialise transactions on the single connection
      const run = lock.then(async () => {
        db.exec('BEGIN');
        try { const r = await fn(query); db.exec('COMMIT'); return r; } catch (e) { try { db.exec('ROLLBACK'); } catch { /* ignore */ } throw e; }
      });
      lock = run.catch(() => {});
      return run;
    },
  };
}

// ───────────────────────── store ─────────────────────────
class Store {
  constructor(driver, { mode, persistent }) { this.d = driver; this.mode = mode; this.persistent = persistent; }
  q(sql, params) { return this.d.query(sql, params); }
  table(col) { const t = COLLECTIONS[col]; if (!t) throw new Error(`Unknown collection: ${col}`); return t; }

  fromRow(T, row) {
    if (!row) return null;
    const o = { ...row };
    for (const [c, def] of Object.entries(T.columns)) {
      const v = o[c];
      if (v === null || v === undefined) continue;
      if (def.type === 'bool') o[c] = !!v;
      else if (def.type === 'json') o[c] = typeof v === 'string' ? JSON.parse(v) : v;
      else if (def.type === 'ts' && v instanceof Date) o[c] = v.toISOString();
    }
    return o;
  }
  toDb(T, c, v) {
    if (v === null || v === undefined) return null;
    const t = T.columns[c].type;
    if (t === 'json') return JSON.stringify(v);
    if (t === 'ts' && v instanceof Date) return v.toISOString();
    return v;
  }
  where(T, where) {
    const params = [], parts = [];
    for (const [k, v] of Object.entries(where || {})) {
      if (!T.columns[k]) throw new Error(`Unknown column: ${k}`);
      if (v === null) parts.push(`${k} IS NULL`); else { params.push(v); parts.push(`${k} = $${params.length}`); }
    }
    return { sql: parts.length ? ` WHERE ${parts.join(' AND ')}` : '', params };
  }

  async init() { await this.ensureSchema(); await seedBasics(this); }

  async ensureSchema() {
    let ver = null;
    try { ver = (await this.q(`SELECT value FROM settings WHERE name = 'schema_version'`)).rows[0]?.value ?? null; } catch { ver = null; }   // table not there yet
    if (ver === String(SCHEMA_VERSION)) return;
    const stmts = ddl(this.d.dialect);
    await this.d.tx(async (q) => {
      if (this.d.dialect === 'pg') await q('SELECT pg_advisory_xact_lock($1)', [84729113]);   // only one cold start migrates
      for (const s of stmts) await q(s);
      await q(`INSERT INTO settings (name, value, updated_at) VALUES ('schema_version', $1, $2) ON CONFLICT (name) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`, [String(SCHEMA_VERSION), now()]);
    });
  }

  // ── generic CRUD ──
  async list(col, where, o = {}) {
    const t = this.table(col);
    if (t === 'products') return this._products({ where, ...o });
    const T = TABLES[t], w = this.where(T, where), params = [...w.params];
    let sql = `SELECT * FROM ${t}${w.sql} ORDER BY id ${o.desc ? 'DESC' : 'ASC'}`;
    if (o.limit) { params.push(o.limit); sql += ` LIMIT $${params.length}`; }
    return (await this.q(sql, params)).rows.map((r) => this.fromRow(T, r));
  }
  async get(col, id) {
    const t = this.table(col), n = Number(id);
    if (!Number.isInteger(n)) return null;
    if (t === 'products') return (await this._products({ id: n }))[0] ?? null;
    return this.fromRow(TABLES[t], (await this.q(`SELECT * FROM ${t} WHERE id = $1`, [n])).rows[0]);
  }
  async insert(col, doc) {
    const t = this.table(col);
    if (t === 'products') return this._saveProduct(null, doc);
    const T = TABLES[t], cols = Object.keys(T.columns).filter((c) => c !== 'id' && doc[c] !== undefined);
    const sql = cols.length ? `INSERT INTO ${t} (${cols.join(', ')}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING *` : `INSERT INTO ${t} DEFAULT VALUES RETURNING *`;
    return this.fromRow(T, (await this.q(sql, cols.map((c) => this.toDb(T, c, doc[c])))).rows[0]);
  }
  async update(col, id, patch) {
    const t = this.table(col);
    if (t === 'products') return this._saveProduct(Number(id), patch);
    const T = TABLES[t], cols = Object.keys(T.columns).filter((c) => c !== 'id' && patch[c] !== undefined);
    if (!cols.length) return this.get(col, id);
    const sql = `UPDATE ${t} SET ${cols.map((c, i) => `${c} = $${i + 1}`).join(', ')} WHERE id = $${cols.length + 1} RETURNING *`;
    return this.fromRow(T, (await this.q(sql, [...cols.map((c) => this.toDb(T, c, patch[c])), Number(id)])).rows[0]);
  }
  async remove(col, id) { const n = Number(id); return Number.isInteger(n) && (await this.q(`DELETE FROM ${this.table(col)} WHERE id = $1`, [n])).rowCount > 0; }
  async removeWhere(col, where) { const t = this.table(col), w = this.where(TABLES[t], where); return (await this.q(`DELETE FROM ${t}${w.sql}`, w.params)).rowCount; }
  async increment(col, id, field, by = 1) {
    const t = this.table(col); if (!TABLES[t].columns[field]) throw new Error('Unknown column');
    await this.q(`UPDATE ${t} SET ${field} = ${field} + $1 WHERE id = $2`, [by, Number(id)]);
  }
  async count(col, where) { const t = this.table(col), w = this.where(TABLES[t], where); return Number((await this.q(`SELECT COUNT(*) AS n FROM ${t}${w.sql}`, w.params)).rows[0].n); }

  // ── settings (key / value) ──
  async settingsAll() { return (await this.q('SELECT name, value FROM settings')).rows.filter((r) => r.name !== 'schema_version'); }
  async settingSet(name, value) { await this.q(`INSERT INTO settings (name, value, updated_at) VALUES ($1, $2, $3) ON CONFLICT (name) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`, [name, value, now()]); }
  async settingDelete(name) { await this.q('DELETE FROM settings WHERE name = $1', [name]); }

  // ── admin tools ──
  async tableCounts() { const out = []; for (const t of TABLE_ORDER) out.push({ name: t, rows: Number((await this.q(`SELECT COUNT(*) AS n FROM ${t}`)).rows[0].n), comment: TABLES[t].comment }); return out; }
  async exportAll() {
    const out = { exported_at: now(), schema_version: SCHEMA_VERSION, tables: {} };
    for (const t of TABLE_ORDER) {
      if (t === 'settings') continue;
      out.tables[t] = (await this.q(`SELECT * FROM ${t} ORDER BY ${TABLES[t].pk || 'id'}`)).rows.map((r) => { const o = this.fromRow(TABLES[t], r); if (t === 'users') delete o.password; return o; });
    }
    return out;
  }

  // ── products: one logical object = products + product_specs + product_sources + price_history ──
  async _products({ id = null, where = {}, desc = false, limit = 0 } = {}) {
    const T = TABLES.products, w = this.where(T, id ? { ...where, id } : where), params = [...w.params];
    let sql = `SELECT * FROM products${w.sql} ORDER BY id ${desc ? 'DESC' : 'ASC'}`;
    if (limit) { params.push(limit); sql += ` LIMIT $${params.length}`; }
    const prods = (await this.q(sql, params)).rows;
    if (!prods.length) return [];
    const f = id ? ' WHERE product_id = $1' : '', fp = id ? [id] : [];
    const [specs, srcs, hist] = await Promise.all([
      this.q(`SELECT product_id, k, v FROM product_specs${f} ORDER BY product_id, sort_order, id`, fp),
      this.q(`SELECT * FROM product_sources${f} ORDER BY product_id, id`, fp),
      this.q(id ? 'SELECT h.source_id, h.recorded_on, h.price FROM price_history h JOIN product_sources s ON s.id = h.source_id WHERE s.product_id = $1 ORDER BY h.source_id, h.recorded_on' : 'SELECT source_id, recorded_on, price FROM price_history ORDER BY source_id, recorded_on', fp),
    ]);
    const hBy = new Map(); for (const h of hist.rows) (hBy.get(h.source_id) || hBy.set(h.source_id, []).get(h.source_id)).push({ d: h.recorded_on, p: h.price });
    const sBy = new Map(); for (const s of srcs.rows) {
      const { id: sid, product_id, ...rest } = s;
      const o = { ...rest, updated_at: rest.updated_at instanceof Date ? rest.updated_at.toISOString() : rest.updated_at, history: hBy.get(sid) || [] };
      (sBy.get(product_id) || sBy.set(product_id, []).get(product_id)).push(o);
    }
    const kBy = new Map(); for (const s of specs.rows) (kBy.get(s.product_id) || kBy.set(s.product_id, []).get(s.product_id)).push({ k: s.k, v: s.v });
    return prods.map((p) => ({ ...this.fromRow(T, p), specs: kBy.get(p.id) || [], sources: sBy.get(p.id) || [] }));
  }

  async _saveProduct(id, doc) {
    const T = TABLES.products, cols = Object.keys(T.columns).filter((c) => c !== 'id' && doc[c] !== undefined), vals = cols.map((c) => this.toDb(T, c, doc[c]));
    const pid = await this.d.tx(async (q) => {
      let pid = id;
      if (id == null) {
        const sql = cols.length ? `INSERT INTO products (${cols.join(', ')}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING id` : 'INSERT INTO products DEFAULT VALUES RETURNING id';
        pid = (await q(sql, vals)).rows[0].id;
      } else if (cols.length) {
        const r = await q(`UPDATE products SET ${cols.map((c, i) => `${c} = $${i + 1}`).join(', ')} WHERE id = $${cols.length + 1}`, [...vals, id]);
        if (!r.rowCount) return null;
      } else if (!(await q('SELECT 1 AS x FROM products WHERE id = $1', [id])).rows.length) return null;

      if (Array.isArray(doc.specs)) {
        await q('DELETE FROM product_specs WHERE product_id = $1', [pid]);
        const sp = doc.specs.filter((s) => s && s.k && s.v);
        if (sp.length) await q(`INSERT INTO product_specs (product_id, k, v, sort_order) VALUES ${sp.map((_, i) => `($1, $${i * 3 + 2}, $${i * 3 + 3}, $${i * 3 + 4})`).join(', ')}`, [pid, ...sp.flatMap((s, i) => [String(s.k), String(s.v), i])]);
      }
      if (Array.isArray(doc.sources)) {
        const existing = (await q('SELECT id, platform FROM product_sources WHERE product_id = $1', [pid])).rows, keep = new Set(), seen = new Set();
        for (const s of doc.sources) {
          if (!s || !s.platform || seen.has(s.platform)) continue; seen.add(s.platform);
          const f = [s.icon || '', Number(s.price) || 0, Number(s.original_price) || 0, s.currency || 'PKR', s.availability || 'in_stock', s.shipping || '', s.delivery_days || '', s.seller || '', s.rating ?? null, s.url || '', s.updated_at || now()];
          const found = existing.find((e) => e.platform === s.platform);
          let sid;
          if (found) { sid = found.id; await q('UPDATE product_sources SET icon=$2, price=$3, original_price=$4, currency=$5, availability=$6, shipping=$7, delivery_days=$8, seller=$9, rating=$10, url=$11, updated_at=$12 WHERE id=$1', [sid, ...f]); }
          else sid = (await q('INSERT INTO product_sources (product_id, platform, icon, price, original_price, currency, availability, shipping, delivery_days, seller, rating, url, updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING id', [pid, s.platform, ...f])).rows[0].id;
          keep.add(sid);
          await q('DELETE FROM price_history WHERE source_id = $1', [sid]);
          const h = (Array.isArray(s.history) ? s.history : []).filter((x) => x && x.d);
          if (h.length) await q(`INSERT INTO price_history (source_id, recorded_on, price) VALUES ${h.map((_, i) => `($1, $${i * 2 + 2}, $${i * 2 + 3})`).join(', ')}`, [sid, ...h.flatMap((x) => [String(x.d), Number(x.p) || 0])]);
        }
        for (const e of existing) if (!keep.has(e.id)) await q('DELETE FROM product_sources WHERE id = $1', [e.id]);
      }
      return pid;
    });
    return pid == null ? null : this.get('products', pid);
  }
}

// ───────────────────────── entry point ─────────────────────────
let ready = null;
export function getDB() {
  if (ready) return ready;
  ready = (async () => {
    const url = dbUrl();
    let store;
    if (url) store = new Store(await pgDriver(url), { mode: 'postgres', persistent: true });
    else {
      const file = process.env.SC_DB_FILE || (process.env.VERCEL ? ':memory:' : path.join(process.cwd(), '.data', 'smartcompare.sqlite'));
      store = new Store(await sqliteDriver(file), { mode: file === ':memory:' ? 'memory' : 'sqlite', persistent: file !== ':memory:' });
    }
    await store.init();
    return store;
  })().catch((e) => { ready = null; throw e; });       // allow a retry after a failed connection
  return ready;
}
export function _resetDB() { ready = null; }
