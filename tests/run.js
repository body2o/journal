// Run with:  node tests/run.js      (no dependencies)
const assert = require('assert');
const { esc, jsAttr, safeColor, newId, num, localDateStr, localDateTimeStr, parseLocalDate, formatBytes } = require('../js/utils.js');
const S = require('../js/stats.js');
let passed = 0;
function t(name, fn) { try { fn(); passed++; console.log('  ok  ' + name); } catch (e) { console.error('FAIL  ' + name + '\n      ' + e.message); process.exitCode = 1; } }

console.log('utils');
t('esc escapes all HTML-significant characters', () => assert.strictEqual(esc(`<img src=x onerror="a()"> & 'q'`), '&lt;img src=x onerror=&quot;a()&quot;&gt; &amp; &#39;q&#39;'));
t('esc handles null/undefined/numbers', () => { assert.strictEqual(esc(null), ''); assert.strictEqual(esc(undefined), ''); assert.strictEqual(esc(5), '5'); });
t('jsAttr output cannot break out of onclick="..."', () => {
  const out = jsAttr(`x"); alert(1); ("`);
  assert.ok(!out.includes('"'), 'raw double quote present: ' + out);
});
t('safeColor accepts hex only', () => { assert.strictEqual(safeColor('#aabbcc'), '#aabbcc'); assert.strictEqual(safeColor('red;background:url(x)'), '#4f8cff'); });
t('newId is unique across a tight loop', () => { const s = new Set(); for (let i = 0; i < 5000; i++) s.add(newId('tr')); assert.strictEqual(s.size, 5000); });
t('num falls back safely', () => { assert.strictEqual(num('1.5'), 1.5); assert.strictEqual(num(null), 0); assert.strictEqual(num('x', 7), 7); });

t('localDateStr uses the LOCAL calendar day (not UTC)', () => {
  const d = new Date(2026, 0, 5, 0, 30); // 00:30 local on 5 Jan — toISOString() would say 4 Jan in UTC+2
  assert.strictEqual(localDateStr(d), '2026-01-05');
  assert.strictEqual(localDateTimeStr(d), '2026-01-05T00:30');
});
t('parseLocalDate keeps YYYY-MM-DD on the same calendar day and rejects invalid input', () => {
  const d = parseLocalDate('2026-04-01');
  assert.ok(d instanceof Date);
  assert.strictEqual(d.getFullYear(), 2026);
  assert.strictEqual(d.getMonth(), 3);
  assert.strictEqual(d.getDate(), 1);
  assert.strictEqual(parseLocalDate(''), null);
  assert.strictEqual(parseLocalDate('not-a-date'), null);
});
t('formatBytes', () => { assert.strictEqual(formatBytes(512), '512 B'); assert.strictEqual(formatBytes(1536), '1.5 KB'); assert.strictEqual(formatBytes(5 * 1048576), '5.0 MB'); });

console.log('stats');
const T = (pct, date) => ({ resultPct: pct, result: S.classifyResult(pct, 0.1), date: date || '2026-01-01' });
t('classifyResult default threshold 0.1', () => { assert.strictEqual(S.classifyResult(0.05), 'BE'); assert.strictEqual(S.classifyResult(-0.05), 'BE'); assert.strictEqual(S.classifyResult(0.1), 'Win'); assert.strictEqual(S.classifyResult(-0.1), 'Loss'); });
t('classifyResult custom threshold', () => { assert.strictEqual(S.classifyResult(0.4, 0.5), 'BE'); assert.strictEqual(S.classifyResult(0.6, 0.5), 'Win'); assert.strictEqual(S.classifyResult(0.05, 0), 'Win'); });
t('winRate ignores BE', () => assert.strictEqual(S.winRate([T(2), T(-1), T(0.01), T(0.02)]), 50));
t('winRate with no trades = 0', () => assert.strictEqual(S.winRate([]), 0));
t('profitFactor = gross profit / gross loss', () => assert.strictEqual(S.profitFactor([T(3), T(1), T(-2)]), 2));
t('profitFactor differs from payoff ratio when win counts differ', () => {
  const trades = [T(3), T(1), T(-2)]; // PF = 4/2 = 2 ; payoff = avg win 2 / avg loss 2 = 1
  assert.strictEqual(S.payoffRatio(trades), 1);
  assert.notStrictEqual(S.profitFactor(trades), S.payoffRatio(trades));
});
t('profitFactor edge cases', () => { assert.strictEqual(S.profitFactor([]), null); assert.strictEqual(S.profitFactor([T(2)]), Infinity); assert.strictEqual(S.profitFactor([T(-2)]), 0); });
t('payoffRatio needs both wins and losses', () => { assert.strictEqual(S.payoffRatio([T(2)]), null); });
t('sumPct vs compoundedPct', () => {
  const tr = [T(10, '2026-01-01'), T(10, '2026-01-02')];
  assert.strictEqual(S.sumPct(tr), 20);
  assert.ok(Math.abs(S.compoundedPct(tr) - 21) < 1e-9);
});
t('compoundedPct is order-independent of input array', () => {
  const a = [T(10, '2026-01-02'), T(-5, '2026-01-01')];
  assert.ok(Math.abs(S.compoundedPct(a) - S.compoundedPct([...a].reverse())) < 1e-9);
});
t('maxDrawdown peak-to-trough', () => assert.strictEqual(S.maxDrawdown([T(5, '2026-01-01'), T(-3, '2026-01-02'), T(-4, '2026-01-03'), T(6, '2026-01-04')]), 7));
t('compoundedPct and maxDrawdown tolerate missing or invalid dates', () => {
  const tr = [T(10, ''), T(-5, 'bad-date')];
  assert.ok(Number.isFinite(S.compoundedPct(tr)));
  assert.ok(Number.isFinite(S.maxDrawdown(tr)));
});

console.log(`\n${passed} passed${process.exitCode ? ', some FAILED' : ''}`);
