// ============================================================
// STATS — pure functions (no DOM, no globals) so they can be unit-tested
//   node tests/run.js
// ============================================================
(function (root) {
  const n = v => { const x = typeof v === 'number' ? v : parseFloat(v); return isNaN(x) ? 0 : x; };

  // Result bucket from a % outcome. threshold = |%| below which a trade is breakeven.
  function classifyResult(pct, threshold) {
    const th = (threshold === undefined || threshold === null || isNaN(threshold)) ? 0.1 : threshold;
    if (Math.abs(pct) < th) return 'BE';
    return pct > 0 ? 'Win' : 'Loss';
  }

  // Win rate excludes breakevens. Returns an integer 0-100.
  function winRate(trades) {
    const wins = trades.filter(t => t.result === 'Win').length;
    const nonBe = trades.filter(t => t.result !== 'BE').length;
    return nonBe ? Math.round(wins / nonBe * 100) : 0;
  }

  // TRUE profit factor = gross profit / gross loss.
  // null  -> no trades with a result yet
  // Infinity -> profits but no losses
  function profitFactor(trades) {
    let gp = 0, gl = 0;
    trades.forEach(t => { const p = n(t.resultPct); if (p > 0) gp += p; else if (p < 0) gl += -p; });
    if (gp === 0 && gl === 0) return null;
    if (gl === 0) return Infinity;
    return gp / gl;
  }

  // Payoff ratio = average win / average loss (what the old "Profit Factor" actually showed).
  function payoffRatio(trades) {
    const w = trades.filter(t => t.result === 'Win').map(t => n(t.resultPct));
    const l = trades.filter(t => t.result === 'Loss').map(t => Math.abs(n(t.resultPct)));
    if (!w.length || !l.length) return null;
    const aw = w.reduce((a, b) => a + b, 0) / w.length;
    const al = l.reduce((a, b) => a + b, 0) / l.length;
    return al > 0 ? aw / al : null;
  }

  // Simple sum of per-trade % (an approximation of growth).
  function sumPct(trades) { return trades.reduce((s, t) => s + n(t.resultPct), 0); }

  const dateTs = s => {
    if (!s) return 0;
    const str = String(s).trim();
    const d = /^\d{4}-\d{2}-\d{2}$/.test(str) ? new Date(str + 'T12:00:00') : new Date(str);
    return isNaN(d.getTime()) ? 0 : d.getTime();
  };

  // Compounded return in %, trades in chronological order.
  function compoundedPct(trades) {
    const sorted = [...trades].sort((a, b) => dateTs(a.date) - dateTs(b.date));
    let eq = 1;
    sorted.forEach(t => { eq *= 1 + n(t.resultPct) / 100; });
    return (eq - 1) * 100;
  }

  // Peak-to-trough drawdown of the cumulative (summed) % curve.
  function maxDrawdown(trades) {
    let maxDd = 0, cum = 0, peak = 0;
    [...trades].sort((a, b) => dateTs(a.date) - dateTs(b.date)).forEach(t => {
      cum += n(t.resultPct); if (cum > peak) peak = cum;
      if (peak - cum > maxDd) maxDd = peak - cum;
    });
    return maxDd;
  }

  const api = { classifyResult, winRate, profitFactor, payoffRatio, sumPct, compoundedPct, maxDrawdown };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Stats = api;
})(typeof window !== 'undefined' ? window : this);
