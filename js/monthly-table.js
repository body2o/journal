// ============================================================
// MONTHLY TABLE
// ============================================================
function renderMonthlyTable() {
  const trades = getTrades();
  const monthNames = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  const years = new Set([new Date().getFullYear()]); trades.forEach(t => { const d = parseLocalDate(t.date); if (d) years.add(d.getFullYear()); });
  const yearList = [...years].sort((a,b) => b-a);
  const sel = document.getElementById('monthly-year-filter'); if (!sel) return;
  const currentVal = parseInt(sel.value) || yearList[0];
  sel.innerHTML = yearList.map(y => `<option value="${y}" ${y === currentVal ? 'selected' : ''}>${y}</option>`).join('');
  const selectedYear = parseInt(sel.value) || yearList[0];
  const monthData = Array.from({length:12}, (_,i) => ({ month:i, trades:0, wins:0, losses:0, bes:0, pct:0 }));
  trades.forEach(t => { const d = parseLocalDate(t.date); if (!d || d.getFullYear() !== selectedYear) return; const m = d.getMonth(); monthData[m].trades++; monthData[m].pct += (t.resultPct||0); if (t.result === 'Win') monthData[m].wins++; if (t.result === 'Loss') monthData[m].losses++; if (t.result === 'BE') monthData[m].bes++; });
  const now = new Date();
  document.getElementById('monthly-rows').innerHTML = monthData.map(m => {
    const nonBe = m.trades - m.bes;
    const wr = nonBe > 0 ? (m.wins/nonBe*100) : null;
    const isCurrentMonth = (m.month === now.getMonth() && selectedYear === now.getFullYear());
    const isEmpty = m.trades === 0;
    let barColor = 'var(--green)'; if (wr !== null && wr < 50) barColor = 'var(--red)'; else if (wr !== null && wr < 65) barColor = 'var(--yellow)';
    const wrCell = wr !== null ? `<div class="wr-bar-wrap"><span style="font-family:'JetBrains Mono',monospace;font-weight:700;font-size:13px;color:${barColor};min-width:54px">${wr.toFixed(1)}%</span><div class="wr-bar-bg"><div class="wr-bar-fill" style="width:${wr}%;background:${barColor}"></div></div></div>` : `<span style="color:var(--text3)">—</span>`;
    const pctStr = isEmpty ? '<span style="color:var(--text3)">—</span>' : `<span class="${m.pct >= 0 ? 'pnl-pos' : 'pnl-neg'}">${m.pct >= 0 ? '+' : ''}${m.pct.toFixed(2)}%</span>`;
    const dotColor = isEmpty ? 'var(--surface3)' : (m.pct > 0 ? 'var(--green)' : m.pct < 0 ? 'var(--red)' : 'var(--text3)');
    return `<tr class="monthly-row ${isEmpty ? 'empty-month' : ''}" onclick="${isEmpty ? '' : `goToCalendar(${selectedYear},${m.month})`}">
      <td><div class="month-name-cell"><div class="month-dot" style="background:${dotColor}"></div>${monthNames[m.month]}${isCurrentMonth ? '<span style="font-size:11px;background:rgba(79,140,255,0.15);color:var(--accent2);padding:1px 7px;border-radius:6px;font-weight:700;margin-left:6px">NOW</span>' : ''}</div></td>
      <td>${wrCell}</td><td>${pctStr}</td>
      <td style="color:var(--accent2);font-weight:700;font-family:'JetBrains Mono',monospace">${m.trades||'0'}</td>
      <td style="color:var(--green);font-weight:700">${m.wins||'0'}</td>
      <td style="color:var(--red);font-weight:700">${m.losses||'0'}</td>
      <td><span style="color:var(--text3);font-weight:600;font-family:'JetBrains Mono',monospace">${m.bes||'0'}</span></td>
    </tr>`;
  }).join('');
}
