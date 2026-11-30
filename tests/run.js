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
t('formatBytes', () => {
  assert.strictEqual(formatBytes(512), '512 B');
  assert.strictEqual(formatBytes(1536), '1.5 KB');
  assert.strictEqual(formatBytes(5 * 1048576), '5.0 MB');
  assert.strictEqual(formatBytes(2.5 * 1073741824), '2.50 GB');
  assert.strictEqual(formatBytes(1.5 * 1099511627776), '1.50 TB');
});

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

console.log('discipline & psychology');
t('calcChecklistScore handles empty and scored rule sets', () => {
  assert.deepStrictEqual(S.calcChecklistScore([]), { score: null, passed: 0, total: 0, missedRequired: false });
  const res = S.calcChecklistScore([
    { id: '1', text: 'Trend', required: true, checked: true },
    { id: '2', text: 'Level', required: true, checked: false },
    { id: '3', text: 'RR', required: false, checked: true },
    { id: '4', text: 'News', required: false, checked: true }
  ]);
  assert.strictEqual(res.score, 75);
  assert.strictEqual(res.passed, 3);
  assert.strictEqual(res.total, 4);
  assert.strictEqual(res.missedRequired, true);
});
t('calcAdherenceStats splits >=80% followed vs <80% broken and ignores legacy unscored trades', () => {
  const mk = (pct, score, missedRequired) => ({
    ...T(pct),
    checklist: score == null ? null : { score, passed: 4, total: 5, missedRequired: !!missedRequired }
  });
  const trades = [
    mk(2.5, 100, false),
    mk(1.5, 80, false),
    mk(-1.0, 40, true),
    mk(-2.0, 20, true),
    mk(3.0, null, false) // legacy unscored
  ];
  const st = S.calcAdherenceStats(trades, 80);
  assert.strictEqual(st.scoredCount, 4);
  assert.strictEqual(st.unscoredCount, 1);
  assert.strictEqual(st.avgScore, 60);
  assert.strictEqual(st.missedRequiredCount, 2);
  assert.strictEqual(st.followed.count, 2);
  assert.strictEqual(st.followed.winRate, 100);
  assert.strictEqual(st.followed.totalPnl, 4.0);
  assert.strictEqual(st.broken.count, 2);
  assert.strictEqual(st.broken.winRate, 0);
  assert.strictEqual(st.broken.totalPnl, -3.0);
});
t('calcEmotionBreakdown aggregates multi-emotion trades without double-counting and ignores BE in WR', () => {
  const trades = [
    { ...T(3.0), emotions: ['Calm', 'Disciplined', 'calm'] },
    { ...T(0.02), emotions: ['Calm'] }, // BE
    { ...T(-2.0), emotions: ['FOMO', 'Impatient'] },
    { ...T(-1.0), emotions: ['FOMO'] },
    { ...T(1.5), emotions: [] }
  ];
  const rows = S.calcEmotionBreakdown(trades);
  const calm = rows.find(r => r.emotion === 'Calm');
  const fomo = rows.find(r => r.emotion === 'FOMO');
  assert.strictEqual(calm.count, 2);
  assert.strictEqual(calm.winRate, 100);
  assert.ok(Math.abs(calm.totalPnl - 3.02) < 1e-9);
  assert.strictEqual(fomo.count, 2);
  assert.strictEqual(fomo.winRate, 0);
  assert.strictEqual(fomo.totalPnl, -3.0);
  assert.strictEqual(rows[0].emotion, 'Calm'); // tie on count=2, higher totalPnl first
});

console.log('google drive sync');
const GD = require('../js/google-drive.js');
t('Google Drive uses least-privilege drive.file scope only', () => {
  assert.deepStrictEqual(GD.SCOPES, ['https://www.googleapis.com/auth/drive.file']);
});
t('escapeDriveQuery safely escapes quotes and backslashes', () => {
  assert.strictEqual(GD.escapeDriveQuery("Body's Trades\\Sync"), "Body\\'s Trades\\\\Sync");
});
t('buildDriveJournalPayload & validateDriveJournalPayload round-trip cleanly', () => {
  const payload = GD.buildDriveJournalPayload({
    accounts: [{ id: 'a1', name: 'Main', trades: [{ id: 't1' }, { id: 't2' }] }],
    dailyLogs: { '2026-11-30_a1': { id: 'l1' } },
    calendarDayColors: { a1: { '2026-11-30': '#22c55e' } },
    tags: ['Breakout'],
    customEmotions: [{ label: 'Focused', group: 'constructive' }],
    currentAccountId: 'a1',
    settings: { tp_theme_name: 'Obsidian' }
  });
  assert.strictEqual(payload.app, 'bodys-trades');
  assert.strictEqual(payload.counts.strategies, 1);
  assert.strictEqual(payload.counts.trades, 2);
  assert.strictEqual(payload.counts.journalDays, 1);
  assert.strictEqual(GD.validateDriveJournalPayload(payload).ok, true);
  assert.strictEqual(GD.validateDriveJournalPayload({ app: 'other' }).ok, false);
});
t('diffDriveImages identifies uploads, downloads, and orphans accurately', () => {
  const diff = GD.diffDriveImages(
    ['img_a', 'img_b'],
    [
      { id: 'f1', name: 'img_b', appProperties: { imgKey: 'img_b' } },
      { id: 'f2', name: 'img_old', appProperties: { imgKey: 'img_old' } }
    ]
  );
  assert.deepStrictEqual(diff.toUpload, ['img_a']);
  assert.deepStrictEqual(diff.toDownload.map(x => x.key), ['img_b']);
  assert.deepStrictEqual(diff.orphans.map(x => x.key), ['img_old']);
});

console.log('local folder sync');
const LF = require('../js/local-folder.js');
t('sanitizeImageFilename produces cross-platform safe names with extensions', () => {
  assert.strictEqual(LF.sanitizeImageFilename('trade_1/2:Weekly', 'image/webp'), 'trade_1_2_Weekly.webp');
  assert.strictEqual(LF.sanitizeImageFilename('..hidden_key', 'image/png'), 'hidden_key.png');
  assert.strictEqual(LF.stripImageExtension('trade_1_Weekly.webp'), 'trade_1_Weekly');
});
t('buildFolderPayload & validateFolderPayload round-trip cleanly', () => {
  const payload = LF.buildFolderPayload({
    accounts: [{ id: 'a1', name: 'Main', trades: [{ id: 't1' }] }],
    dailyLogs: { '2026-11-30_a1': { id: 'l1' } },
    calendarDayColors: {},
    tags: ['Setup A'],
    customEmotions: [],
    currentAccountId: 'a1',
    settings: { tp_theme_name: 'Obsidian' }
  }, { img_1: 'img_1.webp' });
  assert.strictEqual(payload.app, 'bodys-trades');
  assert.strictEqual(payload.counts.trades, 1);
  assert.strictEqual(payload.imageManifest.img_1, 'img_1.webp');
  assert.strictEqual(LF.validateFolderPayload(payload).ok, true);
  assert.strictEqual(LF.validateFolderPayload({ app: 'bad' }).ok, false);
});
t('diffFolderImages detects already-written files via manifest or stripped extension', () => {
  const res = LF.diffFolderImages(
    ['img_a', 'img_b', 'img_c'],
    ['img_a.webp', 'custom_b.png'],
    { img_b: 'custom_b.png' }
  );
  assert.deepStrictEqual(res.toWrite, ['img_c']);
  assert.strictEqual(res.present.get('img_a'), 'img_a.webp');
  assert.strictEqual(res.present.get('img_b'), 'custom_b.png');
});

console.log('strategy ai markdown export');
const SE = require('../js/strategy-export.js');
t('slugifyFilename normalizes strategy names cleanly', () => {
  assert.strictEqual(SE.slugifyFilename('ICT London Sweep (v2)!'), 'ict-london-sweep-v2');
  assert.strictEqual(SE.slugifyFilename('   '), 'strategy');
});
t('generateStrategyMarkdown builds AI coaching report with rule leaks, give-back signals, logs, and ZERO screenshots', () => {
  const strat = {
    id: 'strat_1',
    name: 'London Breakout',
    checklistRules: [
      { id: 'r1', text: 'Wait for HTF close', required: true },
      { id: 'r2', text: 'No trading during red news', required: false }
    ],
    trades: [
      {
        id: 't1',
        symbol: 'EURUSD',
        date: '2026-11-28',
        direction: 'Long',
        resultPct: 2.5,
        result: 'Win',
        rr: 2.8,
        session: 'London',
        tags: ['Sweep'],
        emotions: ['Calm', 'Disciplined'],
        notes: 'Clean retest',
        checklist: {
          score: 100, passed: 2, total: 2, missedRequired: false,
          items: [
            { id: 'r1', text: 'Wait for HTF close', required: true, checked: true },
            { id: 'r2', text: 'No trading during red news', required: false, checked: true }
          ]
        },
        charts: {
          '1H': { images: ['trade_t1_1H_0', 'data:image/png;base64,AAAABBBB'], comment: 'Liquidity sweep clean' }
        }
      },
      {
        id: 't2',
        symbol: 'GBPUSD',
        date: '2026-11-29',
        direction: 'Short',
        resultPct: -1.5,
        result: 'Loss',
        rr: 1.8,
        session: 'New York',
        tags: ['Chased'],
        emotions: ['FOMO', 'Impatient'],
        notes: 'Entered before candle close, held past stop',
        checklist: {
          score: 0, passed: 0, total: 2, missedRequired: true,
          items: [
            { id: 'r1', text: 'Wait for HTF close', required: true, checked: false },
            { id: 'r2', text: 'No trading during red news', required: false, checked: false }
          ]
        },
        charts: {
          '15M': { images: ['trade_t2_15M_0'], comment: 'Jumped early' }
        }
      }
    ]
  };
  const logs = {
    '2026-11-29_strat_1': {
      id: '2026-11-29_strat_1',
      accountId: 'strat_1',
      date: '2026-11-29',
      generalNotes: 'Felt rushed after missing London open',
      timeframeData: {
        Daily: { comment: 'Bearish bias intact', images: ['log_secret_img_key'] }
      }
    },
    '2026-11-29_other_strat': {
      id: '2026-11-29_other_strat',
      accountId: 'other_strat',
      date: '2026-11-29',
      generalNotes: 'SHOULD NOT APPEAR IN LONDON BREAKOUT EXPORT',
      timeframeData: {}
    }
  };

  const md = SE.generateStrategyMarkdown(strat, logs, { beThreshold: 0.1, exportedAt: '2026-11-30' });
  assert.ok(md.includes('# Trading Strategy Review — London Breakout'));
  assert.ok(md.includes('## AI Coaching Instructions'));
  assert.ok(md.includes('Wait for HTF close [REQUIRED]'));
  assert.ok(md.includes('Profit Give-Back & Exit Signals'));
  assert.ok(md.includes('Liquidity sweep clean'));
  assert.ok(md.includes('Felt rushed after missing London open'));
  assert.ok(md.includes('Bearish bias intact'));
  // Strictly isolated to selected strategy & strictly excludes all screenshots/base64/image keys
  assert.ok(!md.includes('SHOULD NOT APPEAR'));
  assert.ok(!md.includes('data:image/'));
  assert.ok(!md.includes('trade_t1_1H_0'));
  assert.ok(!md.includes('trade_t2_15M_0'));
  assert.ok(!md.includes('log_secret_img_key'));
});

console.log(`\n${passed} passed${process.exitCode ? ', some FAILED' : ''}`);
