const { JSDOM, VirtualConsole } = require('jsdom');
const fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..', '..');
const vc = new VirtualConsole();
let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8').replace(/<script src="https?:[^>]*><\/script>/g, '');
html = html.replace(/<script src="(js\/[^"]+)"><\/script>/g, (m, f) => `<script>${fs.readFileSync(path.join(root, f), 'utf8')}\n//# sourceURL=${f}</script>`);
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/', virtualConsole: vc,
  beforeParse(w) { require('fake-indexeddb/auto'); w.indexedDB = global.indexedDB; w.IDBKeyRange = global.IDBKeyRange;
    w.Chart = function () { return { destroy() {}, update() {} }; }; w.matchMedia = () => ({ matches: false, addListener() {}, addEventListener() {} });
    w.HTMLCanvasElement.prototype.getContext = () => new Proxy({}, { get: () => () => ({}), set: () => true }); w.URL.createObjectURL = () => 'blob:x'; } });
const w = dom.window;

// ── in-memory fake Supabase ──
const db = {}; let failDeletes = false; const deleteLog = [];
const T = n => db[n] || (db[n] = new Map());
function mock() {
  return { from(table) {
    const ctx = { table, filters: [], lo: 0, hi: 1e9 };
    const rows = () => [...T(table).values()].filter(r => ctx.filters.every(f => f(r)));
    const q = {
      select() { return q; }, order() { return q; },
      range(a, b) { ctx.lo = a; ctx.hi = b; return q; },
      in(col, vals) { ctx.filters.push(r => vals.includes(r[col])); return q; },
      eq(col, v) { ctx.filters.push(r => r[col] === v); return q; },
      maybeSingle() { return Promise.resolve({ data: rows()[0] || null, error: null }); },
      upsert(data) { [].concat(data).forEach(r => T(table).set(r.id, { ...(T(table).get(r.id) || {}), ...r })); return Promise.resolve({ error: null }); },
      delete() { ctx.del = true; return q; },
      then(res, rej) {
        if (ctx.del) {
          if (failDeletes) return Promise.resolve({ error: { message: 'offline' } }).then(res, rej);
          rows().forEach(r => { T(table).delete(r.id); deleteLog.push(table + ':' + r.id); });
          return Promise.resolve({ error: null }).then(res, rej);
        }
        return Promise.resolve({ data: rows().slice(ctx.lo, ctx.hi + 1), error: null }).then(res, rej);
      }
    };
    return q;
  } };
}
const g = n => w.eval(n);
let passed = 0; const ok = (n) => { passed++; console.log('  ok  ' + n); };

setTimeout(async () => {
  try {
    w.eval('SUPABASE_URL="https://x.supabase.co"; supabaseClient = (' + mock.toString() + ')()'); // placeholder, replaced below
  } catch (e) {}
  w.__mock = mock(); w.eval('supabaseClient = window.__mock; SUPABASE_URL="https://x.supabase.co"');
  w.showConfirm = async () => true;
  const ac = g('accounts')[0];

  // 1) PAGINATION: 2500 trades in the cloud must all arrive
  T('accounts').set(ac.id, { id: ac.id, name: ac.name, color: '#4f8cff' });
  for (let i = 0; i < 2500; i++) T('trades').set('c' + i, { id: 'c' + i, account_id: ac.id, symbol: 'S' + i, date: '2026-01-01', direction: 'Long', result_pct: 1, result: 'Win', tags: [], charts: {} });
  await w.pullFromSupabase();
  assert.strictEqual(g('accounts')[0].trades.length, 2500); ok('pull loads all 2500 trades (pagination)');

  // 2) REMOTE DELETE is mirrored; local-only trade survives
  g('accounts')[0].trades.push({ id: 'local-only', symbol: 'LOC', date: '2026-01-02', direction: 'Long', resultPct: 1, result: 'Win', tags: [], charts: {} });
  T('trades').delete('c0'); T('trades').delete('c1');
  await w.pullFromSupabase();
  const ids = new Set(g('accounts')[0].trades.map(t => t.id));
  assert.ok(!ids.has('c0') && !ids.has('c1')); assert.ok(ids.has('local-only')); assert.strictEqual(g('accounts')[0].trades.length, 2499);
  ok('trades deleted on another device are removed here; never-synced trade is kept');

  // 3) Choosing "Keep" re-uploads instead of deleting
  w.showConfirm = async () => false;
  T('trades').delete('c2');
  await w.pullFromSupabase();
  assert.ok(g('accounts')[0].trades.some(t => t.id === 'c2')); await w.syncToSupabase();
  assert.ok(T('trades').has('c2')); ok('"Keep" restores the trade to the cloud on next push');
  w.showConfirm = async () => true;

  // 4) OFFLINE DELETE is queued, not resurrected by pull, then flushed
  g('accounts')[0].trades = g('accounts')[0].trades.filter(t => t.id !== 'c5');
  failDeletes = true; await w.autoDelete('trades', 'c5');
  assert.ok(T('trades').has('c5')); assert.strictEqual(JSON.parse(w.localStorage.getItem('tp_pending_deletes::https://x.supabase.co')).length, 1);
  await w.pullFromSupabase();
  assert.ok(!g('accounts')[0].trades.some(t => t.id === 'c5')); ok('failed delete is queued and the trade is not resurrected by pull');
  failDeletes = false; await w.flushPendingDeletes();
  assert.ok(!T('trades').has('c5')); assert.strictEqual(JSON.parse(w.localStorage.getItem('tp_pending_deletes::https://x.supabase.co')).length, 0); ok('queued delete is sent once back online');

  // 5) deleting a trade removes its cloud images
  T('chart_images').set('imgA', { id: 'imgA', data: 'data:x' }); T('chart_images').set('imgB', { id: 'imgB', data: 'data:x' });
  await w.deleteImagesFromCloud(['imgA']);
  assert.ok(!T('chart_images').has('imgA') && T('chart_images').has('imgB')); ok('deleteImagesFromCloud removes only the given images');

  // 6) orphan cleanup deletes only unreferenced cloud images
  T('trades').set('c10', { ...T('trades').get('c10'), charts: { Weekly: { images: ['imgB'] } } });
  T('chart_images').set('orphan1', { id: 'orphan1', data: 'data:x' });
  await w.cleanupOrphanCloudImages();
  assert.ok(T('chart_images').has('imgB') && !T('chart_images').has('orphan1')); ok('orphan cleanup keeps referenced images, deletes the rest');

  // 7) strategy delete wipes its cloud data
  await w.deleteAccountFromCloud(ac.id, []);
  assert.strictEqual(T('trades').size, 0); assert.strictEqual(T('accounts').size, 0); ok('deleteAccountFromCloud removes trades + profile');

  // 8) stale image-trade links are removed
  T('trade_image_links').set('L1', { id: 'L1', log_id: 'log1' }); T('trade_image_links').set('L2', { id: 'L2', log_id: 'log1' });
  await w.syncImageTradeLinks('log1', '2026-01-01', 'a', { Daily: { imageLinks: ['tradeX'] } }); // wants log1_Daily_0 only
  assert.ok(!T('trade_image_links').has('L1') && !T('trade_image_links').has('L2') && T('trade_image_links').has('log1_Daily_0')); ok('stale image-trade link rows are cleaned up');

  // 9) BE threshold setting
  w.localStorage.setItem('tp_be_threshold', '0.5');
  assert.strictEqual(w.calcResult(0.3), 'BE'); assert.strictEqual(w.calcResult(0.6), 'Win'); ok('breakeven threshold setting is honoured');
  console.log(`\n${passed} sync checks passed`);
  process.exit(0);
}, 1500);
