// ============================================================
// DASHBOARD
// ============================================================
function renderDashboard() {
  const trades = getTrades();
  const wins = trades.filter(t => t.result === 'Win').length;
  const losses = trades.filter(t => t.result === 'Loss').length;
  const nonBeCount = trades.filter(t => t.result !== 'BE').length;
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
  document.getElementById('top-symbols').innerHTML = top.length ? top.map(([s,v]) => `<div style="display:flex;justify-content:space-between;padding:10px 0;border-bottom:1px solid var(--border)"><span><b>${esc(s)}</b> <span style="color:var(--text3)">(${v.count})</span></span><span class="${v.pct >= 0 ? 'pnl-pos' : 'pnl-neg'}">${v.pct >= 0 ? '+' : ''}${v.pct.toFixed(2)}%</span></div>`).join('') : '<div class="empty-state">No data</div>';
  const sesMap = {}; trades.forEach(t => { const s = t.session || 'Other'; if (!sesMap[s]) sesMap[s] = { pct: 0, count: 0, wins: 0, bes: 0 }; sesMap[s].pct += (t.resultPct || 0); sesMap[s].count++; if (t.result === 'Win') sesMap[s].wins++; if (t.result === 'BE') sesMap[s].bes++; });
  document.getElementById('session-stats').innerHTML = Object.entries(sesMap).map(([k,v]) => { const sessionNonBe = v.count - v.bes; const wrPct = sessionNonBe > 0 ? Math.round(v.wins/sessionNonBe*100) : (v.wins > 0 ? 100 : 0); return `<div style="display:flex;justify-content:space-between;padding:10px 0;border-bottom:1px solid var(--border)"><span>${esc(k)}</span><span><span class="${v.pct >= 0 ? 'pnl-pos' : 'pnl-neg'}">${v.pct >= 0 ? '+' : ''}${v.pct.toFixed(2)}%</span> <span style="color:var(--text3);font-size:12px">(${wrPct}% WR)</span></span></div>`; }).join('') || '<div class="empty-state">—</div>';
  const winTrades = trades.filter(t => t.result === 'Win');
  const lossTrades = trades.filter(t => t.result === 'Loss');
  const avgWin = winTrades.length ? winTrades.reduce((s,t) => s + num(t.resultPct), 0) / winTrades.length : null;
  const avgLoss = lossTrades.length ? Math.abs(lossTrades.reduce((s,t) => s + num(t.resultPct), 0) / lossTrades.length) : null;
  // Profit factor = gross profit / gross loss (the old figure was avg win / avg loss, now shown as "Payoff Ratio")
  const pfVal = Stats.profitFactor(trades);
  const pf = pfVal === null ? '—' : (pfVal === Infinity ? '∞' : pfVal.toFixed(2));
  const payoffVal = Stats.payoffRatio(trades);
  const payoff = payoffVal === null ? '—' : payoffVal.toFixed(2);
  const totalPct = Stats.sumPct(trades);
  const compounded = Stats.compoundedPct(trades);
  const expectancy = trades.length ? (totalPct / trades.length) : 0;

  // ── Max Drawdown (peak-to-trough of the cumulative % curve) ──
  const maxDd = Stats.maxDrawdown(trades);

  // Best / Worst trade
  const best = trades.length ? trades.reduce((b,t) => Math.max(b, num(t.resultPct)), -Infinity) : null;
  const worst = trades.length ? trades.reduce((b,t) => Math.min(b, num(t.resultPct)), Infinity) : null;

  // Per-trade risk-adjusted return (mean / sample stdev)
  const pcts = trades.map(t => num(t.resultPct));
  const mean = pcts.length ? pcts.reduce((s,v) => s+v, 0) / pcts.length : 0;
  const variance = pcts.length > 1 ? pcts.reduce((s,v) => s+(v-mean)**2, 0) / (pcts.length - 1) : 0;
  const stdev = Math.sqrt(variance);
  const sharpe = stdev > 0 ? (mean / stdev).toFixed(2) : '—';

  document.getElementById('advanced-stats').innerHTML = `
    <div style="padding:10px 0;border-bottom:1px solid var(--border);display:flex;justify-content:space-between">
      <span title="Simple sum of every trade's result %. Not compounded.">Total P&L % (sum)</span>
      <span class="${totalPct >= 0 ? 'pnl-pos' : 'pnl-neg'}" style="font-weight:700">${totalPct >= 0 ? '+' : ''}${totalPct.toFixed(2)}%</span>
    </div>
    <div style="padding:10px 0;border-bottom:1px solid var(--border);display:flex;justify-content:space-between">
      <span title="Each trade's % applied to the running balance in date order (assumes full position size every trade).">Compounded Return</span>
      <span class="${compounded >= 0 ? 'pnl-pos' : 'pnl-neg'}" style="font-weight:700">${compounded >= 0 ? '+' : ''}${compounded.toFixed(2)}%</span>
    </div>
    <div style="padding:10px 0;border-bottom:1px solid var(--border);display:flex;justify-content:space-between">
      <span>Expectancy per Trade</span>
      <span style="font-family:'JetBrains Mono',monospace;font-weight:700;color:var(--accent2)">${expectancy >= 0 ? '+' : ''}${expectancy.toFixed(2)}%</span>
    </div>
    <div style="padding:10px 0;border-bottom:1px solid var(--border);display:flex;justify-content:space-between">
      <span>Avg Win %</span>
      <span class="pnl-pos" style="font-weight:700">${avgWin !== null ? '+' + avgWin.toFixed(2) + '%' : '—'}</span>
    </div>
    <div style="padding:10px 0;border-bottom:1px solid var(--border);display:flex;justify-content:space-between">
      <span>Avg Loss %</span>
      <span class="pnl-neg" style="font-weight:700">${avgLoss !== null ? '-' + avgLoss.toFixed(2) + '%' : '—'}</span>
    </div>
    <div style="padding:10px 0;border-bottom:1px solid var(--border);display:flex;justify-content:space-between">
      <span title="Gross profit ÷ gross loss">Profit Factor</span>
      <span style="color:var(--cyan);font-weight:700;font-family:'JetBrains Mono',monospace">${pf}</span>
    </div>
    <div style="padding:10px 0;border-bottom:1px solid var(--border);display:flex;justify-content:space-between">
      <span title="Average win ÷ average loss">Payoff Ratio</span>
      <span style="color:var(--cyan);font-weight:700;font-family:'JetBrains Mono',monospace">${payoff}</span>
    </div>
    <div style="padding:10px 0;border-bottom:1px solid var(--border);display:flex;justify-content:space-between">
      <span>Best Trade</span>
      <span class="${best !== null && best < 0 ? 'pnl-neg' : 'pnl-pos'}" style="font-weight:700;font-family:'JetBrains Mono',monospace">${best !== null ? (best >= 0 ? '+' : '') + best.toFixed(2) + '%' : '—'}</span>
    </div>
    <div style="padding:10px 0;border-bottom:1px solid var(--border);display:flex;justify-content:space-between">
      <span>Worst Trade</span>
      <span class="${worst !== null && worst > 0 ? 'pnl-pos' : 'pnl-neg'}" style="font-weight:700;font-family:'JetBrains Mono',monospace">${worst !== null ? (worst >= 0 ? '+' : '') + worst.toFixed(2) + '%' : '—'}</span>
    </div>
    <div style="padding:10px 0;border-bottom:1px solid var(--border);display:flex;justify-content:space-between">
      <span>Max Drawdown</span>
      <span class="pnl-neg" style="font-weight:700;font-family:'JetBrains Mono',monospace">${maxDd > 0 ? '-' + maxDd.toFixed(2) + '%' : '0.00%'}</span>
    </div>
    <div style="padding:10px 0;display:flex;justify-content:space-between">
      <span title="Mean trade % ÷ std dev of trade % (per-trade risk-adjusted return)">Sharpe (per trade)</span>
      <span style="font-weight:700;font-family:'JetBrains Mono',monospace;color:${sharpe !== '—' ? (parseFloat(sharpe) >= 1 ? 'var(--green)' : 'var(--yellow)') : 'var(--text3)'}">${sharpe}</span>
    </div>
  `;

  // ── Streak & No-Trade-Days calculations ──
  if (!trades.length) {
    document.getElementById('streak-stats').innerHTML = '<div style="padding:10px 0;color:var(--text3);font-size:13px">No data yet</div>';
    return;
  }

  // Sort trades by date ascending
  const sorted = [...trades].sort((a, b) => {
    const da = parseLocalDate(a.date), db = parseLocalDate(b.date);
    return (da ? da.getTime() : 0) - (db ? db.getTime() : 0);
  });

  // ── 1. Max Win Streak & Max Loss Streak (per trade sequence) ──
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
    // BE resets neither streak intentionally — treat as neutral
  });

  // ── 2. Max consecutive days without any trade ──
  // Collect all unique trading days
  const tradingDays = new Set(sorted.map(t => String(t.date || '').slice(0, 10)).filter(s => /^\d{4}-\d{2}-\d{2}$/.test(s)));
  const daysSorted = [...tradingDays].sort();
  let maxNoDays = 0;
  for (let i = 1; i < daysSorted.length; i++) {
    const prev = new Date(daysSorted[i - 1] + 'T12:00:00');
    const curr = new Date(daysSorted[i] + 'T12:00:00');
    const diff = Math.round((curr - prev) / 86400000) - 1; // gap between trade days
    if (diff > maxNoDays) maxNoDays = diff;
  }
  // Also check gap from last trade day to today
  if (daysSorted.length) {
    const lastDay = new Date(daysSorted[daysSorted.length - 1] + 'T12:00:00');
    const today = new Date(); today.setHours(12, 0, 0, 0);
    const diffToday = Math.round((today - lastDay) / 86400000) - 1;
    if (diffToday > maxNoDays) maxNoDays = diffToday;
  }

  const streakEl = document.getElementById('streak-stats');
  streakEl.innerHTML = `
    <div style="padding:10px 0;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;align-items:center">
      <span style="display:flex;align-items:center;gap:6px">🔥 <span>Max Win Streak</span></span>
      <span style="font-family:'JetBrains Mono',monospace;font-weight:800;font-size:16px;color:var(--green)">${maxWinStreak > 0 ? maxWinStreak + ' W' : '—'}</span>
    </div>
    <div style="padding:10px 0;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;align-items:center">
      <span style="display:flex;align-items:center;gap:6px">💀 <span>Max Loss Streak</span></span>
      <span style="font-family:'JetBrains Mono',monospace;font-weight:800;font-size:16px;color:var(--red)">${maxLossStreak > 0 ? maxLossStreak + ' L' : '—'}</span>
    </div>
    <div style="padding:10px 0;display:flex;justify-content:space-between;align-items:center">
      <span style="display:flex;align-items:center;gap:6px">😴 <span>Max Days Without Trade</span></span>
      <span style="font-family:'JetBrains Mono',monospace;font-weight:800;font-size:16px;color:var(--yellow)">${maxNoDays > 0 ? maxNoDays + ' days' : '0 days'}</span>
    </div>
  `;
}
