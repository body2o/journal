// ============================================================
// DASHBOARD
// ============================================================
function renderDashboard() {
  const trades = getTrades();
  const wins = trades.filter(t => t.result === 'Win').length;
  const losses = trades.filter(t => t.result === 'Loss').length;
  const wr = Stats.winRate(trades);
  const maxMoveValues = trades.filter(t => t.rr != null && !isNaN(parseFloat(t.rr))).map(t => parseFloat(t.rr));
  const avgMaxMove = maxMoveValues.length ? maxMoveValues.reduce((a,b)=>a+b,0) / maxMoveValues.length : 0;
  const bes = trades.filter(t => t.result === 'BE').length;
  document.getElementById('win-rate').textContent = wr + '%';
  document.getElementById('win-loss-text').textContent = `${wins}W / ${losses}L`;
  const beEl = document.getElementById('be-count-text');
  if (beEl) beEl.textContent = bes > 0 ? bes + ' BE' : '';
  document.getElementById('rr-ratio').textContent = avgMaxMove.toFixed(2) + '%';
}
function renderAnalyticsWidgets() {
  const trades = getTrades();
  const symMap = {}; trades.forEach(t => { if (!symMap[t.symbol]) symMap[t.symbol] = { pct: 0, count: 0 }; symMap[t.symbol].pct += (t.resultPct || 0); symMap[t.symbol].count++; });
  const top = Object.entries(symMap).sort((a,b) => b[1].pct - a[1].pct).slice(0,4);
  document.getElementById('top-symbols').innerHTML = top.length ? top.map(([s,v]) => `<div class="metric-list-row"><span class="metric-list-label"><b class="symbol">${esc(s)}</b> <span class="metric-list-meta">· ${v.count}</span></span><span class="metric-list-val ${v.pct >= 0 ? 'pnl-pos' : 'pnl-neg'}">${v.pct >= 0 ? '+' : ''}${v.pct.toFixed(2)}%</span></div>`).join('') : '<div class="empty-state" style="padding:20px 0">No trades yet</div>';

  const sesMap = {}; trades.forEach(t => { const s = t.session || 'Other'; if (!sesMap[s]) sesMap[s] = { pct: 0, count: 0, wins: 0, bes: 0 }; sesMap[s].pct += (t.resultPct || 0); sesMap[s].count++; if (t.result === 'Win') sesMap[s].wins++; if (t.result === 'BE') sesMap[s].bes++; });
  document.getElementById('session-stats').innerHTML = Object.entries(sesMap).map(([k,v]) => { const sessionNonBe = v.count - v.bes; const wrPct = sessionNonBe > 0 ? Math.round(v.wins/sessionNonBe*100) : (v.wins > 0 ? 100 : 0); return `<div class="metric-list-row"><span class="metric-list-label">${esc(k)}</span><span style="display:inline-flex;align-items:center;gap:6px;"><span class="metric-list-val ${v.pct >= 0 ? 'pnl-pos' : 'pnl-neg'}">${v.pct >= 0 ? '+' : ''}${v.pct.toFixed(2)}%</span><span class="metric-list-meta">${wrPct}% WR</span></span></div>`; }).join('') || '<div class="empty-state" style="padding:20px 0">No session data</div>';

  const winTrades = trades.filter(t => t.result === 'Win');
  const lossTrades = trades.filter(t => t.result === 'Loss');
  const avgWin = winTrades.length ? winTrades.reduce((s,t) => s + num(t.resultPct), 0) / winTrades.length : null;
  const avgLoss = lossTrades.length ? Math.abs(lossTrades.reduce((s,t) => s + num(t.resultPct), 0) / lossTrades.length) : null;
  const pfVal = Stats.profitFactor(trades);
  const pf = pfVal === null ? '—' : (pfVal === Infinity ? '∞' : pfVal.toFixed(2));
  const payoffVal = Stats.payoffRatio(trades);
  const payoff = payoffVal === null ? '—' : payoffVal.toFixed(2);
  const totalPct = Stats.sumPct(trades);
  const compounded = Stats.compoundedPct(trades);
  const expectancy = trades.length ? (totalPct / trades.length) : 0;
  const maxDd = Stats.maxDrawdown(trades);
  const best = trades.length ? trades.reduce((b,t) => Math.max(b, num(t.resultPct)), -Infinity) : null;
  const worst = trades.length ? trades.reduce((b,t) => Math.min(b, num(t.resultPct)), Infinity) : null;

  const pcts = trades.map(t => num(t.resultPct));
  const mean = pcts.length ? pcts.reduce((s,v) => s+v, 0) / pcts.length : 0;
  const variance = pcts.length > 1 ? pcts.reduce((s,v) => s+(v-mean)**2, 0) / (pcts.length - 1) : 0;
  const stdev = Math.sqrt(variance);
  const sharpe = stdev > 0 ? (mean / stdev).toFixed(2) : '—';

  document.getElementById('advanced-stats').innerHTML = `
    <div class="metric-list-row">
      <span class="metric-list-label" title="Simple sum of every trade's result %. Not compounded.">Total P&amp;L % (sum)</span>
      <span class="metric-list-val ${totalPct >= 0 ? 'pnl-pos' : 'pnl-neg'}">${totalPct >= 0 ? '+' : ''}${totalPct.toFixed(2)}%</span>
    </div>
    <div class="metric-list-row">
      <span class="metric-list-label" title="Each trade's % applied to the running balance in date order (assumes full position size every trade).">Compounded Return</span>
      <span class="metric-list-val ${compounded >= 0 ? 'pnl-pos' : 'pnl-neg'}">${compounded >= 0 ? '+' : ''}${compounded.toFixed(2)}%</span>
    </div>
    <div class="metric-list-row">
      <span class="metric-list-label">Expectancy / Trade</span>
      <span class="metric-list-val" style="color:var(--accent2)">${expectancy >= 0 ? '+' : ''}${expectancy.toFixed(2)}%</span>
    </div>
    <div class="metric-list-row">
      <span class="metric-list-label">Avg Win %</span>
      <span class="metric-list-val pnl-pos">${avgWin !== null ? '+' + avgWin.toFixed(2) + '%' : '—'}</span>
    </div>
    <div class="metric-list-row">
      <span class="metric-list-label">Avg Loss %</span>
      <span class="metric-list-val pnl-neg">${avgLoss !== null ? '-' + avgLoss.toFixed(2) + '%' : '—'}</span>
    </div>
    <div class="metric-list-row">
      <span class="metric-list-label" title="Gross profit ÷ gross loss">Profit Factor</span>
      <span class="metric-list-val" style="color:var(--cyan)">${pf}</span>
    </div>
    <div class="metric-list-row">
      <span class="metric-list-label" title="Average win ÷ average loss">Payoff Ratio</span>
      <span class="metric-list-val" style="color:var(--cyan)">${payoff}</span>
    </div>
    <div class="metric-list-row">
      <span class="metric-list-label">Best Trade</span>
      <span class="metric-list-val ${best !== null && best < 0 ? 'pnl-neg' : 'pnl-pos'}">${best !== null ? (best >= 0 ? '+' : '') + best.toFixed(2) + '%' : '—'}</span>
    </div>
    <div class="metric-list-row">
      <span class="metric-list-label">Worst Trade</span>
      <span class="metric-list-val ${worst !== null && worst > 0 ? 'pnl-pos' : 'pnl-neg'}">${worst !== null ? (worst >= 0 ? '+' : '') + worst.toFixed(2) + '%' : '—'}</span>
    </div>
    <div class="metric-list-row">
      <span class="metric-list-label">Max Drawdown</span>
      <span class="metric-list-val pnl-neg">${maxDd > 0 ? '-' + maxDd.toFixed(2) + '%' : '0.00%'}</span>
    </div>
    <div class="metric-list-row">
      <span class="metric-list-label" title="Mean trade % ÷ std dev of trade % (per-trade risk-adjusted return)">Sharpe (per trade)</span>
      <span class="metric-list-val" style="color:${sharpe !== '—' ? (parseFloat(sharpe) >= 1 ? 'var(--green)' : 'var(--yellow)') : 'var(--text3)'}">${sharpe}</span>
    </div>
  `;

  if (!trades.length) {
    document.getElementById('streak-stats').innerHTML = '<div class="empty-state" style="padding:20px 0">No streak data yet</div>';
    return;
  }

  const sorted = [...trades].sort((a, b) => {
    const da = parseLocalDate(a.date), db = parseLocalDate(b.date);
    return (da ? da.getTime() : 0) - (db ? db.getTime() : 0);
  });

  let maxWinStreak = 0, maxLossStreak = 0;
  let curWin = 0, curLoss = 0;
  sorted.forEach(t => {
    if (t.result === 'Win') {
      curWin++; curLoss = 0;
      if (curWin > maxWinStreak) maxWinStreak = curWin;
    } else if (t.result === 'Loss') {
      curLoss++; curWin = 0;
      if (curLoss > maxLossStreak) maxLossStreak = curLoss;
    }
  });

  const tradingDays = new Set(sorted.map(t => String(t.date || '').slice(0, 10)).filter(s => /^\d{4}-\d{2}-\d{2}$/.test(s)));
  const daysSorted = [...tradingDays].sort();
  let maxNoDays = 0;
  for (let i = 1; i < daysSorted.length; i++) {
    const prev = new Date(daysSorted[i - 1] + 'T12:00:00');
    const curr = new Date(daysSorted[i] + 'T12:00:00');
    const diff = Math.round((curr - prev) / 86400000) - 1;
    if (diff > maxNoDays) maxNoDays = diff;
  }
  if (daysSorted.length) {
    const lastDay = new Date(daysSorted[daysSorted.length - 1] + 'T12:00:00');
    const today = new Date(); today.setHours(12, 0, 0, 0);
    const diffToday = Math.round((today - lastDay) / 86400000) - 1;
    if (diffToday > maxNoDays) maxNoDays = diffToday;
  }

  const streakEl = document.getElementById('streak-stats');
  streakEl.innerHTML = `
    <div class="metric-list-row">
      <span class="metric-list-label">${typeof icon === 'function' ? icon('trendUp', 13) : ''} Max Win Streak</span>
      <span class="metric-list-val" style="color:var(--green)">${maxWinStreak > 0 ? maxWinStreak + ' W' : '—'}</span>
    </div>
    <div class="metric-list-row">
      <span class="metric-list-label">${typeof icon === 'function' ? icon('trendDown', 13) : ''} Max Loss Streak</span>
      <span class="metric-list-val" style="color:var(--red)">${maxLossStreak > 0 ? maxLossStreak + ' L' : '—'}</span>
    </div>
    <div class="metric-list-row">
      <span class="metric-list-label">${typeof icon === 'function' ? icon('clock', 13) : ''} Max Days Without Trade</span>
      <span class="metric-list-val" style="color:var(--yellow)">${maxNoDays > 0 ? maxNoDays + ' days' : '0 days'}</span>
    </div>
  `;
}
