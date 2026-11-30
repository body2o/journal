const { JSDOM, VirtualConsole } = require('jsdom');
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..', '..');
const errors = [];
const vc = new VirtualConsole();
vc.on('jsdomError', e => errors.push('jsdomError: ' + (e.detail && e.detail.message || e.message)));
vc.on('error', m => errors.push('console.error: ' + m));

let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
// drop external CDN scripts, inline the local ones in order
html = html.replace(/<script src="https?:[^>]*><\/script>/g, '');
html = html.replace(/<script src="(js\/[^"]+)"><\/script>/g, (m, f) => `<script>${fs.readFileSync(path.join(root, f), 'utf8')}\n//# sourceURL=${f}</script>`);

const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/', virtualConsole: vc,
  beforeParse(w) {
    require('fake-indexeddb/auto');
    w.indexedDB = global.indexedDB; w.IDBKeyRange = global.IDBKeyRange;
    w.Chart = function () { return { destroy() {}, update() {}, data: {}, options: {} }; };
    w.Chart.register = () => {};
    w.matchMedia = w.matchMedia || (() => ({ matches: false, addListener() {}, addEventListener() {} }));
    w.HTMLCanvasElement.prototype.getContext = () => new Proxy({}, { get: () => () => ({}) , set: () => true });
    w.URL.createObjectURL = () => 'blob:x';
    w.confirm = () => true;
  } });
const w = dom.window;
setTimeout(async () => {
  try {
    const XSS = `<img src=x onerror="window.__pwned=1">`;
    const QUOTE = `a"); window.__pwned=2; ("`;
    // hostile data in every user-controlled field
    const ac = accounts_get(w);
    ac.name = XSS;
    ac.trades = [
      { id: QUOTE, symbol: XSS, date: '2026-11-20T12:00:00', direction: XSS, resultPct: 2.5, result: 'Win', rr: XSS, session: XSS, notes: XSS, tags: [XSS, QUOTE], confirmations: [XSS], charts: { [XSS]: { images: [], comment: XSS } } },
      { id: 't2', symbol: 'EUR', date: '2026-11-20T12:00:00', direction: 'Short', resultPct: null, result: 'Loss', tags: [], charts: {} },
      { id: 't3', symbol: 'GBP', date: '2026-11-21T12:00:00', direction: 'Long', resultPct: -1, result: 'Loss', tags: [], charts: {} }
    ];
    w.saveAccounts();
    w.saveAllTags([XSS, QUOTE]);
    w.eval('dailyLogs')['2026-11-20_' + ac.id] = { id: '2026-11-20_' + ac.id, accountId: ac.id, date: '2026-11-20', generalNotes: XSS, timeframeData: { [XSS]: { comment: XSS, images: ['k1'], imageLinks: [QUOTE] } } };
    w.eval('calendarDayColors')[ac.id] = { '2026-11-20': 'red;background:url(//evil)' };
    w.eval("currentLogDate='2026-11-20'");
    w.eval('calDate=new Date(2026,10,1)');
    const run = async (name, fn) => { try { await fn(); } catch (e) { errors.push(name + ' threw: ' + e.message); } };
    await run('renderStrategySwitcher', () => w.renderStrategySwitcher());
    await run('renderStrategyManager', () => w.renderStrategyManager());
    await run('renderDashboard', () => w.renderDashboard());
    await run('renderCalendar', () => w.renderCalendar());
    await run('renderMonthlyTable', () => w.renderMonthlyTable());
    await run('renderAnalyticsWidgets', () => w.renderAnalyticsWidgets && w.renderAnalyticsWidgets());
    await run('renderDayTrades', () => w.renderDayTrades());
    await run('renderTagFilterPage', () => w.renderTagFilterPage());
    await run('renderModalTagSuggestions', () => w.renderModalTagSuggestions());
    await run('showDayTrades', () => w.showDayTrades(2026, 10, 20, '2026-11-20'));
    await run('renderExamplesPage', () => w.renderExamplesPage());
    await run('renderTfArea', () => w.renderTfArea());
    await run('showTfTradePicker', () => w.showTfTradePicker(w.document.body, XSS, 0));

    // 1) no script ran
    console.log('pwned flag:', w.__pwned);
    // 2) no injected elements anywhere
    const injected = w.document.querySelectorAll('img[src="x"], img[onerror]');
    console.log('injected <img onerror> elements:', injected.length);
    // 3) inline handlers survive hostile ids: click them
    let clicked = 0;
    w.document.querySelectorAll('[onclick]').forEach(el => { const oc = el.getAttribute('onclick'); if (/openModal|toggleFilterTag|addSuggestedTag|exampleSlide|openChartLightbox/.test(oc)) { try { el.click(); } catch (e) {} clicked++; } });
    console.log('clicked inline handlers:', clicked, ' pwned flag after clicks:', w.__pwned);
    // 4) day colour from storage rejected
    const styled = [...w.document.querySelectorAll('#cal-grid .cal-day')].filter(d => /evil|url\(/.test(d.getAttribute('style') || ''));
    console.log('calendar cells with hostile style:', styled.length);
    // 5) profit factor row
    console.log('advanced stats text:', w.document.getElementById('advanced-stats').textContent.replace(/\s+/g, ' ').slice(0, 260));
  } catch (e) { errors.push('harness: ' + e.stack); }
  console.log('\nERRORS (' + errors.length + '):'); errors.slice(0, 15).forEach(e => console.log(' -', e));
  process.exit(0);
}, 1500);
function accounts_get(w) { return w.eval('accounts')[0]; }
