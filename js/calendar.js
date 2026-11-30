// ============================================================
// CALENDAR
// ============================================================
function renderCalendar() {
  const trades = getTrades();
  const year = calDate.getFullYear(), month = calDate.getMonth();
  const monthNames = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  const titleEl = document.getElementById('cal-title'); if (titleEl) titleEl.textContent = `${monthNames[month]} ${year}`;
  let dayData = {};
  trades.forEach(t => { const d = parseLocalDate(t.date); if (d && d.getFullYear() === year && d.getMonth() === month) { const day = d.getDate(); if (!dayData[day]) dayData[day] = { pct: 0, count: 0 }; dayData[day].pct += (t.resultPct || 0); dayData[day].count++; } });
  // daily logs
  Object.values(dailyLogs).forEach(l => {
    if (l.accountId !== currentAccountId) return;
    const d = new Date(l.date + 'T12:00:00');
    if (d.getFullYear() === year && d.getMonth() === month) {
      const day = d.getDate();
      if (!dayData[day]) dayData[day] = { pct: null, count: 0 };
      dayData[day].hasLog = true;
    }
  });
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month+1, 0).getDate();
  const weekdays = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
  let gridHtml = weekdays.map(d => { const t = ['Mon','Tue','Wed','Thu','Fri'].includes(d); return `<div class="cal-weekday${t?' cal-weekday-trading':''}">${d}</div>`; }).join('');
  const offset = (firstDay + 6) % 7; // Mon=0 ... Sun=6
  for (let i = 0; i < offset; i++) gridHtml += '<div class="cal-day empty"></div>';
  const today = new Date();
  for (let d = 1; d <= daysInMonth; d++) {
    const data = dayData[d]; const pct = data ? data.pct : null; const count = data ? data.count : 0; const hasLog = data ? data.hasLog : false;
    const isToday = (today.getDate() === d && today.getMonth() === month && today.getFullYear() === year);
    let cls = 'cal-day';
    if (hasLog) cls += ' has-log';
    if (isToday) cls += ' today';
    const pctHtml = pct !== null && count > 0 ? `<div class="cal-pnl ${pct > 0 ? 'pos' : pct < 0 ? 'neg' : ''}" style="${pct === 0 ? 'color:var(--text3)' : ''}">${pct > 0 ? '+' : ''}${pct.toFixed(1)}%</div>` : '';
    const countHtml = count > 0 ? `<div class="cal-count">📊 ${count}</div>` : '';
    const logInd = hasLog ? '<div style="font-size:8px;color:var(--text3);margin-top:2px;">📓</div>' : '';
    const dateStr = `${year}-${String(month+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
    const customColor = getCalendarDayColor(dateStr);
    const solidMap = {'rgba(192,86,148':'#c05694','rgba(61,131,209':'#3d83d1','rgba(60,176,91':'#3cb05b','rgba(207,72,96':'#cf4860','rgba(127,144,164':'#7f90a4','rgba(205,131,55':'#cd8337'};
    let colorStyle = '';
    // Only the six preset tints are accepted - the stored value may come from the cloud.
    const solid = customColor && /^rgba\(\d{1,3},\d{1,3},\d{1,3},[0-9.]+\)$/.test(customColor) ? solidMap[customColor.slice(0, customColor.lastIndexOf(','))] : null;
    if (solid) {
      colorStyle = `style="background:${customColor};border-color:${solid};box-shadow:0 0 10px ${customColor};transition:all .2s ease;"`;
    }
    gridHtml += `<div class="${cls}" ${colorStyle} onclick="showDayTrades(${year},${month},${d},'${dateStr}')"><div class="cal-day-num">${d}</div><div class="cal-stats">${pctHtml}${countHtml}${logInd}</div></div>`;
  }
  const gridEl = document.getElementById('cal-grid'); if (gridEl) gridEl.innerHTML = gridHtml;
}
function buildChartPills(trade, dateStr) {
  const pills = [];
  // Trade's own chart uploads
  if (trade.charts && Object.keys(trade.charts).length) {
    Object.entries(trade.charts)
      .filter(([, v]) => v && ((v.images && v.images.length) || v.comment))
      .forEach(([tf]) => pills.push(`<span class="trade-chart-pill" onclick="event.stopPropagation();openChartLightbox(${jsAttr(trade.id)},${jsAttr(tf)})">${esc(tf)}</span>`));
  }
  // TF analysis images linked to this trade (per-image)
  if (dateStr) {
    const log = dailyLogs[dateStr + '_' + currentAccountId];
    if (log && log.timeframeData) {
      Object.entries(log.timeframeData).forEach(([tf, entry]) => {
        const imageLinks = entry.imageLinks || [];
        const images = entry.images || [];
        imageLinks.forEach((linkedId, imgIdx) => {
          if (linkedId === trade.id && images[imgIdx]) {
            pills.push(`<span class="trade-chart-pill" style="background:rgba(167,139,250,0.15);border-color:rgba(167,139,250,0.35);color:var(--purple)" onclick="event.stopPropagation();openTfLightboxFromModalAtImg(${jsAttr(dateStr)},${jsAttr(tf)},${imgIdx})">📊 ${esc(tf)}</span>`);
          }
        });
      });
    }
  }
  return pills.length ? pills.join('') : '<span style="color:var(--text3);font-size:12px">—</span>';
}

function showDayTrades(year, month, day, dateStr) {
  lastClickedDate = dateStr;
  const dayTrades = getTrades().filter(t => { const d = parseLocalDate(t.date); return d && d.getFullYear() === year && d.getMonth() === month && d.getDate() === day; });
  const log = dailyLogs[dateStr + '_' + currentAccountId];
  document.getElementById('day-modal-title').textContent = `📆 ${dateStr}`;
  const body = document.getElementById('day-modal-body');
  const customColor = getCalendarDayColor(dateStr);
  const colorPresets = [
    ['rgba(192,86,148,0.22)', 'Pink',  '#c05694'],
    ['rgba(61,131,209,0.22)', 'Blue',  '#3d83d1'],
    ['rgba(60,176,91,0.22)',  'Green', '#3cb05b'],
    ['rgba(207,72,96,0.22)',  'Red',   '#cf4860'],
    ['rgba(127,144,164,0.22)','Gray',  '#7f90a4'],
    ['rgba(205,131,55,0.22)', 'Orange','#cd8337']
  ];
  let html = `<div style="padding:14px 16px;background:var(--surface2);border:1px solid var(--border);border-radius:14px;margin-bottom:18px;">
    <div style="display:flex;align-items:center;gap:8px;margin-bottom:12px;">
      <span style="font-size:13px;font-weight:800;color:var(--text);letter-spacing:-.3px;">Day Color</span>
      <span style="font-size:11px;color:var(--text3);font-weight:600;">— tint the calendar cell</span>
    </div>
    <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
      ${colorPresets.map(([bg, label, solid]) => {
        const isActive = customColor === bg;
        return `<button onclick="setCalendarDayColor('${dateStr}','${bg}')" style="display:flex;flex-direction:column;align-items:center;gap:4px;background:transparent;border:none;cursor:pointer;padding:0;" title="${label}">
          <div style="width:32px;height:32px;border-radius:10px;background:${bg};border:2px solid ${isActive ? solid : 'var(--border2)'};box-shadow:${isActive ? '0 0 12px ' + solid : 'none'};transition:all .2s ease;transform:${isActive ? 'scale(1.12)' : 'scale(1)'};"></div>
          <span style="font-size:9px;font-weight:700;color:${isActive ? solid : 'var(--text3)'};letter-spacing:.3px;text-transform:uppercase;">${label}</span>
        </button>`;
      }).join('')}
      <div style="width:1px;height:28px;background:var(--border);margin:0 4px;"></div>
      <button onclick="clearCalendarDayColor('${dateStr}')" style="display:flex;flex-direction:column;align-items:center;gap:4px;background:transparent;border:none;cursor:pointer;padding:0;" title="Remove color">
        <div style="width:32px;height:32px;border-radius:10px;border:2px dashed var(--border2);display:flex;align-items:center;justify-content:center;font-size:14px;color:var(--text3);transition:all .2s ease;">✕</div>
        <span style="font-size:9px;font-weight:700;color:var(--text3);letter-spacing:.3px;text-transform:uppercase;">Clear</span>
      </button>
    </div>
  </div>`;
  if (log) {
    html += `<div style="background:var(--surface2);border:1px solid var(--border);border-radius:var(--radius-sm);padding:16px;margin-bottom:18px">`;
    html += `<div style="display:flex;align-items:center;gap:10px;margin-bottom:10px"><span style="font-size:16px;font-weight:800;color:var(--accent2)">📓 Daily Log</span></div>`;
    if (log.generalNotes) html += `<p dir="auto" style="font-size:14px;color:var(--text2);line-height:1.6">${esc(log.generalNotes)}</p>`;
    // TF comments preview (clickable to open lightbox)
    const tfEntries = Object.entries(log.timeframeData || {}).filter(([,v]) => v.comment || (v.images && v.images.length));
    if (tfEntries.length) {
      html += `<div style="margin-top:12px;display:flex;gap:6px;flex-wrap:wrap">`;
      tfEntries.forEach(([tf, v]) => {
        const imgCount = (v.images || []).length;
        html += `<span style="background:rgba(79,140,255,0.12);color:var(--accent2);font-size:12px;font-weight:700;padding:2px 8px;border-radius:6px;border:1px solid rgba(79,140,255,0.2);cursor:pointer;" onclick="openTfLightboxFromModal(${jsAttr(dateStr)},${jsAttr(tf)})">${esc(tf)}${imgCount ? ' 📸('+imgCount+')' : ''}${v.comment ? ' 💬' : ''}</span>`;
      });
      html += '</div>';
    }
    html += '</div>';
  }
  if (!dayTrades.length && !log) { html += '<div class="empty-state">📭 No trades or log on this day.</div>'; }
  else if (dayTrades.length) {
    html += `<div class="table-wrap"><table class="mini-trades-table" style="width:100%"><thead><tr><th>Symbol</th><th>Dir</th><th>Max %</th><th>Result %</th><th>Result</th><th>Charts</th></tr></thead><tbody>${dayTrades.map(t => `<tr><td class="symbol">${esc(t.symbol)}</td><td><span class="badge ${t.direction === 'Long' ? 'badge-long' : 'badge-short'}">${esc(t.direction)}</span></td><td style="font-family:monospace">${t.rr != null && t.rr !== '' ? esc(t.rr) + '%' : '—'}</td><td class="${num(t.resultPct) >= 0 ? 'pnl-pos' : 'pnl-neg'}">${num(t.resultPct) >= 0 ? '+' : ''}${num(t.resultPct).toFixed(2)}%</td><td><span class="badge ${t.result === 'Win' ? 'badge-win' : t.result === 'BE' ? 'badge-be' : 'badge-loss'}">${esc(t.result)}</span></td><td>${buildChartPills(t, dateStr)}</td></tr>`).join('')}</tbody></table></div>`;
  }
  body.innerHTML = html;
  safeClass('day-trades-modal','add','open');
}
async function openTfLightboxFromModal(dateStr, tf) {
  const log = dailyLogs[dateStr + '_' + currentAccountId];
  if (!log || !log.timeframeData) { showToast('No image for this timeframe'); return; }
  const allImages = [];
  for (const frameName of TIMEFRAMES) {
    const entry = log.timeframeData[frameName];
    if (entry && entry.images && entry.images.length > 0) {
      for (let idx = 0; idx < entry.images.length; idx++) {
        const key = entry.images[idx];
        const blobUrl = await ImgStore.get(key);
        allImages.push({ dataUrl: blobUrl || key, tf: frameName, comment: entry.comment || '', localIdx: idx });
      }
    }
  }
  if (!allImages.length) { showToast('No image for this timeframe'); return; }
  let startIdx = allImages.findIndex(img => img.tf === tf);
  if (startIdx === -1) startIdx = 0;
  currentLightboxImages = allImages;
  currentLightboxIndex = startIdx;
  resetLbTransform();
  updateLightbox();
  safeClass('lightbox', 'add', 'open');
}
function closeDayModal() { safeClass('day-trades-modal','remove','open'); }

async function openTfLightboxFromModalAtImg(dateStr, tf, targetImgIdx) {
  const log = dailyLogs[dateStr + '_' + currentAccountId];
  if (!log || !log.timeframeData) { showToast('No image for this timeframe'); return; }
  const allImages = [];
  for (const frameName of TIMEFRAMES) {
    const entry = log.timeframeData[frameName];
    if (entry && entry.images && entry.images.length > 0) {
      for (let idx = 0; idx < entry.images.length; idx++) {
        const key = entry.images[idx];
        const blobUrl = await ImgStore.get(key);
        allImages.push({ dataUrl: blobUrl || key, tf: frameName, comment: entry.comment || '', localIdx: idx });
      }
    }
  }
  if (!allImages.length) { showToast('No image found'); return; }
  // Find the exact image: match tf and localIdx
  let startIdx = allImages.findIndex(img => img.tf === tf && img.localIdx === targetImgIdx);
  if (startIdx === -1) startIdx = 0;
  currentLightboxImages = allImages;
  currentLightboxIndex = startIdx;
  resetLbTransform();
  updateLightbox();
  safeClass('lightbox', 'add', 'open');
}
function changeMonth(dir) { calDate.setMonth(calDate.getMonth() + dir); renderCalendar(); }
function goToCalendar(year, month) { calDate = new Date(year, month, 1); renderCalendar(); renderMonthlyTable(); }
