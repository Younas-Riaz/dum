// Relational database schema (single source of truth).
// The same definitions generate PostgreSQL DDL (Vercel / Neon / Supabase) and SQLite DDL (local dev + tests).
// database/schema.sql is generated from this file:  node lib/schema.js > database/schema.sql
export const SCHEMA_VERSION = 5;

const c = (type, o = {}) => ({ type, ...o });
const text = (o) => c('text', o), int = (o) => c('int', o), real = (o) => c('real', o), bool = (o) => c('bool', o), json = (o) => c('json', o), ts = (o) => c('ts', o);
const createdAt = () => ts({ default: 'now' });
const nul = { nullable: true };

export const TABLES = {
  users: {
    comment: 'Registered accounts (customers and admins)',
    columns: {
      id: c('id'), name: text(), email: text(), email_key: text({ unique: true }), password: text(),
      role: text({ default: 'user', check: "role IN ('user','admin')" }),
      plan: text({ default: 'free', check: "plan IN ('free','basic','premium')" }),
      is_active: bool({ default: true }), avatar: text(nul), last_login: ts(nul), created_at: createdAt(),
    },
  },
  categories: {
    comment: 'Product categories',
    columns: {
      id: c('id'), name: text(), slug: text({ unique: true }), icon: text({ default: '📦' }), description: text({ default: '' }),
      image: text({ default: '' }), sort_order: int({ default: 0 }), is_active: bool({ default: true }), created_at: createdAt(),
    },
  },
  products: {
    comment: 'Catalogue products added by the admin',
    columns: {
      id: c('id'), name: text(), brand: text({ default: '' }), category_id: int({ ref: 'categories', onDelete: 'RESTRICT' }),
      image: text({ default: '' }), description: text({ default: '' }), rating: real({ default: 0 }), review_count: int({ default: 0 }),
      badge: text(nul), badge_color: text({ default: '#0a9168' }), is_active: bool({ default: true }), views: int({ default: 0 }), created_at: createdAt(),
    },
    indexes: [['category_id'], ['is_active']],
  },
  product_specs: {
    comment: 'Specification rows of a product (key / value)',
    columns: { id: c('id'), product_id: int({ ref: 'products' }), k: text(), v: text(), sort_order: int({ default: 0 }) },
    indexes: [['product_id']],
  },
  product_sources: {
    comment: 'Store offers (price per store) of a catalogue product',
    columns: {
      id: c('id'), product_id: int({ ref: 'products' }), platform: text(), icon: text({ default: '' }), price: real(), original_price: real({ default: 0 }),
      currency: text({ default: 'PKR' }), availability: text({ default: 'in_stock' }), shipping: text({ default: 'Free' }), delivery_days: text({ default: '' }),
      seller: text({ default: '' }), rating: real(nul), url: text({ default: '' }), updated_at: ts({ default: 'now' }),
    },
    unique: [['product_id', 'platform']], indexes: [['product_id']],
  },
  price_history: {
    comment: 'Price points over time for every store offer (price chart)',
    columns: { id: c('id'), source_id: int({ ref: 'product_sources' }), recorded_on: text(), price: real() },
    indexes: [['source_id']],
  },
  favorites: {
    comment: 'Products a user saved',
    columns: { id: c('id'), user_id: int({ ref: 'users' }), product_id: int({ ref: 'products' }), created_at: createdAt() },
    unique: [['user_id', 'product_id']], indexes: [['user_id']],
  },
  tracking: {
    comment: 'Price alerts (target price per user and product)',
    columns: {
      id: c('id'), user_id: int({ ref: 'users' }), product_id: int({ ref: 'products' }), target_price: real(),
      is_active: bool({ default: true }), notified: bool({ default: false }), created_at: createdAt(),
    },
    unique: [['user_id', 'product_id']], indexes: [['user_id']],
  },
  notifications: {
    comment: 'In-app notifications',
    columns: {
      id: c('id'), user_id: int({ ref: 'users' }), type: text({ default: 'system' }), title: text(), message: text(), link: text({ default: '' }),
      is_read: bool({ default: false }), created_at: createdAt(),
    },
    indexes: [['user_id', 'is_read']],
  },
  search_history: {
    comment: 'Searches (catalogue, live store, link) for the dashboard and admin charts',
    columns: { id: c('id'), user_id: int({ ref: 'users', onDelete: 'SET NULL', nullable: true }), query: text(), results: int({ default: 0 }), kind: text({ default: 'search' }), created_at: createdAt() },
    indexes: [['user_id'], ['created_at']],
  },
  comparisons: {
    comment: 'Saved comparisons (catalogue ids and live items are kept in the items JSON column)',
    columns: { id: c('id'), user_id: int({ ref: 'users' }), name: text({ default: 'My comparison' }), items: json({ default: '[]' }), created_at: createdAt() },
    indexes: [['user_id']],
  },
  contacts: {
    comment: 'Messages from the contact form',
    columns: {
      id: c('id'), name: text(), email: text(), subject: text({ default: '' }), message: text(),
      status: text({ default: 'unread', check: "status IN ('unread','read','replied')" }), created_at: createdAt(),
    },
    indexes: [['status']],
  },
  subscriptions: {
    comment: 'Plan subscriptions (sandbox billing)',
    columns: {
      id: c('id'), user_id: int({ ref: 'users' }), plan: text(), status: text({ default: 'active' }), price: real({ default: 0 }),
      currency: text({ default: 'PKR' }), started_at: ts({ default: 'now' }), expires_at: ts(nul), created_at: createdAt(),
    },
    indexes: [['user_id']],
  },
  payments: {
    comment: 'Payment records (sandbox gateway - no card data is stored)',
    columns: {
      id: c('id'), user_id: int({ ref: 'users', onDelete: 'SET NULL', nullable: true }), subscription_id: int({ ref: 'subscriptions', onDelete: 'SET NULL', nullable: true }),
      amount: real(), currency: text({ default: 'PKR' }), method: text({ default: '' }), status: text({ default: 'completed' }),
      reference: text({ unique: true }), gateway: text({ default: 'sandbox' }), is_test: bool({ default: true }), created_at: createdAt(),
    },
    indexes: [['user_id']],
  },
  chat_messages: {
    comment: 'Chatbot conversation log',
    columns: {
      id: c('id'), session_id: text(), user_id: int({ ref: 'users', onDelete: 'SET NULL', nullable: true }), role: text({ check: "role IN ('user','bot')" }),
      message: text(), intent: text({ default: '' }), source: text({ default: '' }), created_at: createdAt(),
    },
    indexes: [['session_id'], ['created_at']],
  },
  admin_logs: {
    comment: 'Audit trail of admin actions',
    columns: {
      id: c('id'), admin_id: int({ ref: 'users', onDelete: 'SET NULL', nullable: true }), admin_name: text({ default: '' }), action: text(), details: text({ default: '' }),
      ip: text({ default: '' }), created_at: createdAt(),
    },
  },
  settings: {
    comment: 'Key / value settings (API keys are stored encrypted)',
    pk: 'name',
    columns: { name: c('pk_text'), value: text(), updated_at: ts({ default: 'now' }) },
  },

  // ───────────────────────── v5: live scraping, analytics & Albert ─────────────────────────
  scraped_products: {
    comment: 'Real products fetched from public store pages (never sample data)',
    columns: {
      id: c('id'), fingerprint: text({ unique: true }), name: text(), brand: text({ default: '' }), category: text({ default: '' }),
      image: text({ default: '' }), price: real({ default: 0 }), currency: text({ default: 'USD' }), seller: text({ default: '' }),
      rating: real(nul), review_count: int({ default: 0 }), availability: text({ default: 'unknown' }), condition: text({ default: '' }),
      url: text({ default: '' }), source_url: text({ default: '' }), source: text({ default: '' }), query: text({ default: '' }),
      specs: json({ default: '[]' }), fetched_at: ts({ default: 'now' }), updated_at: ts({ default: 'now' }),
    },
    indexes: [['source'], ['query'], ['fetched_at']],
  },
  scraped_offers: {
    comment: 'Store offers found for one scraped product (same fingerprint across stores)',
    columns: {
      id: c('id'), fingerprint: text(), platform: text(), title: text({ default: '' }), price: real({ default: 0 }),
      currency: text({ default: 'USD' }), seller: text({ default: '' }), rating: real(nul), review_count: int({ default: 0 }),
      availability: text({ default: 'unknown' }), url: text({ default: '' }), source_url: text({ default: '' }), fetched_at: ts({ default: 'now' }),
    },
    unique: [['fingerprint', 'platform']], indexes: [['fingerprint'], ['platform']],
  },
  scraping_logs: {
    comment: 'Every scrape attempt: source, status, item count and duration',
    columns: {
      id: c('id'), source: text(), query: text({ default: '' }), url: text({ default: '' }), status: text({ default: 'ok' }),
      items: int({ default: 0 }), error: text({ default: '' }), duration_ms: int({ default: 0 }), fetched_at: ts({ default: 'now' }),
    },
    indexes: [['source'], ['status'], ['fetched_at']],
  },
  source_status: {
    comment: 'Health of each scraping source (successes, failures, last check)',
    columns: {
      id: c('id'), source: text({ unique: true }), ok: bool({ default: true }), last_check: ts(nul), last_success: ts(nul),
      last_error: text({ default: '' }), failures: int({ default: 0 }), successes: int({ default: 0 }), note: text({ default: '' }),
    },
    indexes: [['source']],
  },
  analytics_events: {
    comment: 'SmartCompare usage events for trends and most-compared (site data only)',
    columns: {
      id: c('id'), type: text(), key: text({ default: '' }), label: text({ default: '' }), meta: json({ default: '{}' }),
      user_id: int({ ref: 'users', onDelete: 'SET NULL', nullable: true }), session_id: text({ default: '' }), created_at: createdAt(),
    },
    indexes: [['type'], ['key'], ['created_at']],
  },
  albert_knowledge: {
    comment: 'Albert RAG knowledge base (retrieved before answering, English + Roman Urdu)',
    columns: {
      id: c('id'), key: text({ unique: true }), question: text({ default: '' }), answer_en: text(), answer_ur: text({ default: '' }),
      tags: text({ default: '' }), source: text({ default: 'seed' }), created_at: createdAt(),
    },
    indexes: [['key']],
  },
};

// route collection name -> table name
export const COLLECTIONS = {
  users: 'users', categories: 'categories', products: 'products', favorites: 'favorites', history: 'search_history', comparisons: 'comparisons',
  tracking: 'tracking', notifications: 'notifications', contacts: 'contacts', subscriptions: 'subscriptions', payments: 'payments', chat: 'chat_messages', logs: 'admin_logs',
  scraped: 'scraped_products', offers: 'scraped_offers', scrapeLogs: 'scraping_logs', sourceStatus: 'source_status', analytics: 'analytics_events', albert: 'albert_knowledge',
};
export const TABLE_ORDER = Object.keys(TABLES);

const TYPE = {
  pg: { id: 'SERIAL PRIMARY KEY', pk_text: 'TEXT PRIMARY KEY', text: 'TEXT', int: 'INTEGER', real: 'DOUBLE PRECISION', bool: 'BOOLEAN', json: 'JSONB', ts: 'TIMESTAMPTZ' },
  sqlite: { id: 'INTEGER PRIMARY KEY AUTOINCREMENT', pk_text: 'TEXT PRIMARY KEY', text: 'TEXT', int: 'INTEGER', real: 'REAL', bool: 'INTEGER', json: 'TEXT', ts: 'TEXT' },
};

function literal(col, d) {
  const v = col.default;
  if (col.type === 'ts' && v === 'now') return d === 'pg' ? 'now()' : "(strftime('%Y-%m-%dT%H:%M:%fZ','now'))";
  if (col.type === 'bool') return d === 'pg' ? (v ? 'TRUE' : 'FALSE') : (v ? '1' : '0');
  if (col.type === 'json') return d === 'pg' ? `'${v}'::jsonb` : `'${v}'`;
  if (typeof v === 'number') return String(v);
  return `'${String(v).replace(/'/g, "''")}'`;
}

function columnDDL(name, col, d) {
  let s = `${name} ${TYPE[d][col.type]}`;
  if (col.type === 'id' || col.type === 'pk_text') return s;
  if (!col.nullable) s += ' NOT NULL';
  if (col.default !== undefined) s += ` DEFAULT ${literal(col, d)}`;
  if (col.unique) s += ' UNIQUE';
  if (col.ref) s += ` REFERENCES ${col.ref}(id) ON DELETE ${col.onDelete || 'CASCADE'}`;
  if (col.check) s += ` CHECK (${col.check})`;
  return s;
}

/** all CREATE TABLE / CREATE INDEX statements for a dialect ('pg' | 'sqlite') */
export function ddl(d = 'pg') {
  const out = [];
  for (const [name, t] of Object.entries(TABLES)) {
    const lines = Object.entries(t.columns).map(([cn, col]) => columnDDL(cn, col, d));
    for (const u of t.unique || []) lines.push(`UNIQUE (${u.join(', ')})`);
    out.push(`CREATE TABLE IF NOT EXISTS ${name} (\n  ${lines.join(',\n  ')}\n)`);
    for (const ix of t.indexes || []) out.push(`CREATE INDEX IF NOT EXISTS idx_${name}_${ix.join('_')} ON ${name} (${ix.join(', ')})`);
  }
  return out;
}

export const schemaSQL = (d = 'pg') => `-- SmartCompare database schema (${d === 'pg' ? 'PostgreSQL' : 'SQLite'}) - schema version ${SCHEMA_VERSION}\n-- Generated from lib/schema.js. The app creates these tables automatically on first start;\n-- you may also paste this file into the Neon / Supabase SQL editor.\n\n${ddl(d).map((s) => s + ';').join('\n\n')}\n`;

export const colInfo = (table, col) => TABLES[table].columns[col];

// CLI: node lib/schema.js [pg|sqlite]
if (process.argv[1] && process.argv[1].endsWith('schema.js')) process.stdout.write(schemaSQL(process.argv[2] || 'pg'));
