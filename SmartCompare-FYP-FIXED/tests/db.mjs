process.env.SC_DB_FILE = ':memory:';

const { getDB, isDuplicate } = await import('../lib/db.js');
const { loadDemoProducts } = await import('../lib/demo-data.js');
const db = await getDB();
const t = (c, m) => { if (!c) { console.log('FAIL', m); process.exitCode = 1; } else console.log('ok  ', m); };
t(db.mode === 'memory', 'mode memory');
t((await db.count('categories')) === 6 && (await db.count('users')) === 1, 'seed: 6 categories + admin only');
t((await db.count('products')) === 0, 'no products by default');
const admin = (await db.list('users'))[0]; t(admin.role === 'admin' && admin.is_active === true && typeof admin.created_at === 'string', 'admin row mapped (bool/ts)');
try { await db.insert('users', { name: 'x', email: 'admin@smartcompare.com', email_key: 'admin@smartcompare.com', password: 'p' }); t(false, 'dup should throw'); } catch (e) { t(isDuplicate(e), 'unique email_key enforced'); }
const n = await loadDemoProducts(db); t(n === 12, 'demo products loaded: ' + n);
t((await loadDemoProducts(db)) === 0, 'demo load is idempotent');
const p = await db.get('products', 1); t(p.name.includes('iPhone') && p.specs.length === 8 && p.sources.length === 4 && p.sources[0].history.length === 7 && p.is_active === true, 'product assembled with specs/sources/history');
const all = await db.list('products'); t(all.length === 12 && all[11].sources.length === 3, 'list products');
t((await db.list('products', { is_active: true })).length === 12, 'filter by bool');
const up = await db.update('products', 1, { name: 'Renamed', specs: [{ k: 'A', v: '1' }], sources: [{ platform: 'Daraz', price: 1000, history: [{ d: '2026-01-01', p: 900 }] }, { platform: 'New', price: 5 }] });
t(up.name === 'Renamed' && up.specs.length === 1 && up.sources.length === 2 && up.sources.find((s) => s.platform === 'Daraz').price === 1000 && up.sources.find((s) => s.platform === 'Daraz').history.length === 1, 'update product rewrites children');
await db.increment('products', 1, 'views', 5); t((await db.get('products', 1)).views === 980 + 5, 'increment views');
const u = await db.insert('users', { name: 'U', email: 'u@x.com', email_key: 'u@x.com', password: 'p' });
await db.insert('favorites', { user_id: u.id, product_id: 1 });
try { await db.insert('favorites', { user_id: u.id, product_id: 1 }); t(false, 'dup fav'); } catch (e) { t(isDuplicate(e), 'unique favorite'); }
const cmp = await db.insert('comparisons', { user_id: u.id, name: 'c', items: [{ kind: 'catalog', id: 1 }, { kind: 'live', name: 'x' }] }); t(Array.isArray(cmp.items) && cmp.items[1].name === 'x', 'json column round-trip');
await db.insert('notifications', { user_id: u.id, title: 't', message: 'm' });
t((await db.list('notifications', { user_id: u.id, is_read: false })).length === 1, 'where bool false');
await db.update('notifications', 1, { is_read: true }); t((await db.list('notifications', { is_read: false })).length === 0, 'update bool');
await db.insert('history', { user_id: null, query: 'q', results: 1, kind: 'live' }); t((await db.list('history', { user_id: null })).length === 1, 'IS NULL filter');
t((await db.list('history', null, { desc: true, limit: 1 })).length === 1, 'desc + limit');
await db.remove('products', 1); t((await db.list('favorites')).length === 0, 'delete product cascades favorites');
t((await db.q('SELECT COUNT(*) AS n FROM product_specs WHERE product_id = 1')).rows[0].n === 0 && (await db.q('SELECT COUNT(*) AS n FROM price_history')).rows[0].n > 0, 'cascade specs; other history kept');
await db.removeWhere('users', { id: u.id }); t((await db.list('comparisons')).length === 0, 'delete user cascades comparisons');
const cat = (await db.list('categories'))[0]; try { await db.remove('categories', cat.id); t(false, 'restrict'); } catch (e) { t(/FOREIGN KEY/i.test(e.message), 'cannot delete category with products (RESTRICT)'); }
await db.settingSet('A', 'x'); await db.settingSet('A', 'y'); t((await db.settingsAll()).find((s) => s.name === 'A').value === 'y', 'settings upsert');
const ex = await db.exportAll(); t(ex.tables.users.every((x) => !('password' in x)) && ex.tables.products.length === 11, 'export hides passwords');
t((await db.tableCounts()).length === 23, '23 tables');
console.log('SQL sample:\n' + '');
