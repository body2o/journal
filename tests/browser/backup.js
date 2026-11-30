// Backup / storage-safety checks (jsdom + fake IndexedDB).  node backup.js
const { JSDOM, VirtualConsole } = require('jsdom');
const fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..', '..');
let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8').replace(/<script src="https?:[^>]*><\/script>/g, '');
html = html.replace(/<script src="(js\/[^"]+)"><\/script>/g, (m, f) => `<script>${fs.readFileSync(path.join(root, f), 'utf8')}\n//# sourceURL=${f}</script>`);
const captured = [];
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/', virtualConsole: new VirtualConsole(),
  beforeParse(w) {
    require('fake-indexeddb/auto'); w.indexedDB = global.indexedDB; w.IDBKeyRange = global.IDBKeyRange;
    w.Chart = function () { return { destroy() {}, update() {} }; };
    w.matchMedia = () => ({ matches: false, addListener() {}, addEventListener() {} });
    w.HTMLCanvasElement.prototype.getContext = () => new Proxy({}, { get: () => () => ({}), set: () => true });
    w.URL.createObjectURL = b => { captured.push(b); return 'blob:x'; };
    w.URL.revokeObjectURL = () => {};
    w.HTMLAnchorElement.prototype.click = function () {};
    w.fetch = global.fetch;   // data: URLs
  } });
const w = dom.window;
let n = 0;
const readBlob = b => new Promise((res, rej) => { const r = new w.FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsText(b); });
async function t(name, fn) { try { await fn(); n++; console.log('  ok  ' + name); } catch (e) { console.error('FAIL  ' + name + '\n      ' + e.message); process.exitCode = 1; } }
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

setTimeout(async () => {
  const ImgStore = w.eval('ImgStore'), Persist = w.eval('Persist');
  const ac = w.eval('accounts')[0];
  ac.trades = [{ id: 'tr1', symbol: 'EURUSD', date: '2026-11-20T12:00', direction: 'Long', resultPct: 2, result: 'Win', tags: [], charts: { Daily: { images: ['img_a'], comment: '' } } }];
  w.saveAccounts();
  w.eval("dailyLogs['2026-11-20_' + accounts[0].id] = { id:'L1', accountId: accounts[0].id, date:'2026-11-20', generalNotes:'n', timeframeData:{} }");
  w.saveDailyLogsLocal();
  await ImgStore.put('img_a', PNG);

  await t('export contains data, settings and the image', async () => {
    await w.exportAllData();
    assert.ok(captured.length, 'no blob produced');
    const obj = JSON.parse(await readBlob(captured[captured.length - 1]));
    assert.strictEqual(obj.app, 'bodys-trades');
    assert.strictEqual(obj.counts.trades, 1);
    assert.strictEqual(obj.data.accounts[0].trades[0].id, 'tr1');
    assert.ok(obj.images.img_a.startsWith('data:image/png'));
    assert.ok(w.localStorage.getItem('tp_last_backup'));
  });
  await t('export without images leaves the images object empty', async () => {
    w.document.getElementById('backup-with-images').checked = false;
    await w.exportAllData();
    const obj = JSON.parse(await readBlob(captured[captured.length - 1]));
    assert.deepStrictEqual(obj.images, {});
    w.document.getElementById('backup-with-images').checked = true;
  });
  await t('merge adds missing items and never overwrites existing ones', () => {
    const cur = { accounts: [{ id: 'a', name: 'A', trades: [{ id: '1', symbol: 'KEEP' }] }], dailyLogs: { k1: { id: 'x' } }, calendarDayColors: {}, tags: ['t1'] };
    const inc = { accounts: [{ id: 'a', name: 'A', trades: [{ id: '1', symbol: 'OVERWRITE' }, { id: '2', symbol: 'NEW' }] }, { id: 'b', name: 'B', trades: [{ id: '3' }] }], dailyLogs: { k1: { id: 'y' }, k2: { id: 'z' } }, calendarDayColors: {}, tags: ['t1', 't2'] };
    const m = w._mergeData(cur, inc);
    assert.strictEqual(m.accounts.find(a => a.id === 'a').trades.find(t => t.id === '1').symbol, 'KEEP');
    assert.strictEqual(m.addedTrades, 2); assert.strictEqual(m.addedLogs, 1);
    assert.deepStrictEqual([...m.tags].sort(), ['t1', 't2']);
  });
  await t('cloud dump converts to the app format', () => {
    const b = w._convertCloudDump({ app: 'bodys-trades-cloud', tables: {
      accounts: [{ id: 'a', name: 'S', color: '#112233' }],
      trades: [{ id: 't', account_id: 'a', symbol: 'X', date: '2026-01-01T10:00', direction: 'Long', result_pct: '1.5', result: 'Win', charts: {} }],
      daily_logs: [{ id: 'l', account_id: 'a', date: '2026-01-01', rating: 3, general_notes: 'g', timeframe_data: {} }],
      calendar_day_colors: [{ id: 'a_2026-01-01', account_id: 'a', date: '2026-01-01', color: '#fff' }], tags: [{ id: 'x', name: 'x' }] }, images: {} });
    assert.strictEqual(b.data.accounts[0].trades[0].resultPct, 1.5);
    assert.ok(b.data.dailyLogs['2026-01-01_a']); assert.strictEqual(b.data.tags[0], 'x');
  });
  await t('safety copies are written and listed', async () => {
    await Persist.snapshot('before test');
    const list = await Persist.listSnapshots();
    assert.ok(list.some(s => s.id === 'auto') && list.some(s => s.id === 'prev'));
    assert.strictEqual(list[0].counts.trades, 1);
  });
  await t('an empty state never overwrites the good "auto" safety copy', async () => {
    const saved = { a: w.localStorage.getItem('tp_accounts'), l: w.localStorage.getItem('tp_daily_logs') };
    w.localStorage.setItem('tp_accounts', '[]'); w.localStorage.setItem('tp_daily_logs', '{}');
    await Persist.snapshot('auto');
    const auto = await ImgStore.backupGet('auto');
    assert.strictEqual(auto.counts.trades, 1);
    w.localStorage.setItem('tp_accounts', saved.a); w.localStorage.setItem('tp_daily_logs', saved.l);
  });
  await t('safety copies can be deleted one by one and all at once', async () => {
    w.showConfirm = () => Promise.resolve(true);
    await Persist.snapshot('before test2');
    await w.deleteSafetyCopy('prev');
    assert.ok(!(await Persist.listSnapshots()).some(s => s.id === 'prev'));
    await w.deleteAllSafetyCopies();
    assert.strictEqual((await Persist.listSnapshots()).length, 0);
    assert.ok(JSON.parse(w.localStorage.getItem('tp_accounts'))[0].trades.length === 1, 'trades must be untouched');
  });
  await t('corrupt localStorage JSON does not throw and is reported', () => {
    w.localStorage.setItem('tp_probe', '{not json');
    assert.deepStrictEqual(w.safeJsonParse('tp_probe', { ok: 1 }), { ok: 1 });
    assert.ok(w.__corruptKeys.includes('tp_probe'));
  });
  await t('quota errors do not throw and show a banner', () => {
    const orig = w.Storage.prototype.setItem;
    w.Storage.prototype.setItem = () => { const e = new Error('full'); e.name = 'QuotaExceededError'; throw e; };
    const ok = Persist.set('tp_x', '1');
    w.Storage.prototype.setItem = orig;
    assert.strictEqual(ok, false);
    assert.ok(w.document.querySelector('#app-alerts .app-alert.error'));
  });
  await t('blob URLs are cached per key (no leak on re-render)', async () => {
    let created = 0; const orig = w.URL.createObjectURL; w.URL.createObjectURL = b => { created++; return 'blob:' + created; };
    const a = await ImgStore.get('img_a'); const b = await ImgStore.get('img_a');
    w.URL.createObjectURL = orig;
    assert.strictEqual(a, b); assert.strictEqual(created, 1);
  });
  await t('old bare-ArrayBuffer image records are still readable', async () => {
    const db = await new Promise(r => { const q = indexedDB.open('bt_images'); q.onsuccess = e => r(e.target.result); });
    await new Promise(r => { const s = db.transaction('imgs', 'readwrite').objectStore('imgs'); s.put(new Uint8Array([137, 80, 78, 71]).buffer, 'legacy'); s.transaction.oncomplete = r; });
    const url = await ImgStore.getDataUrl('legacy');
    assert.ok(url && url.startsWith('data:image/png'));
  });
  console.log('\n' + n + ' backup checks passed');
  process.exit(process.exitCode || 0);
}, 600);
