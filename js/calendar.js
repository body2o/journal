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
    if (count > 0 && pct > 0) cls += ' cal-profit';
    else if (count > 0 && pct < 0) cls += ' cal-loss';
    const pctHtml = pct !== null && count > 0 ? `<div class="cal-pnl ${pct > 0 ? 'pos' : pct < 0 ? 'neg' : ''}" style="${pct === 0 ? 'color:var(--text3)' : ''}">${pct > 0 ? '+' : ''}${pct.toFixed(1)}%</div>` : '';
    const countHtml = count > 0 ? `<div class="cal-count">${count} ${count === 1 ? 'trade' : 'trades'}</div>` : '';
    const logInd = hasLog ? `<span class="cal-log-mark" title="Has journal log">${typeof icon === 'function' ? icon('journal', 11) : ''}</span>` : '';
    const dateStr = `${year}-${String(month+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
    const customColor = getCalendarDayColor(dateStr);
    const solidMap = {'rgba(192,86,148':'#c05694','rgba(61,131,209':'#3d83d1','rgba(60,176,91':'#3cb05b','rgba(207,72,96':'#cf4860','rgba(127,144,164':'#7f90a4','rgba(205,131,55':'#cd8337'};
    let colorStyle = '';
    // Only the six preset tints are accepted - the stored value may come from the cloud.
    const solid = customColor && /^rgba\(\d{1,3},\d{1,3},\d{1,3},[0-9.]+\)$/.test(customColor) ? solidMap[customColor.slice(0, customColor.lastIndexOf(','))] : null;
    if (solid) {
      colorStyle = `style="background:${customColor};border-color:${solid};transition:all .16s ease;"`;
    }
    gridHtml += `<div class="${cls}" ${colorStyle} onclick="showDayTrades(${year},${month},${d},'${dateStr}')"><div class="cal-day-top"><div class="cal-day-num">${d}</div>${logInd}</div><div class="cal-stats">${pctHtml}${countHtml}</div></div>`;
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
            pills.push(`<span class="trade-chart-pill" style="background:rgba(167,139,250,0.14);border-color:rgba(167,139,250,0.32);color:var(--purple)" onclick="event.stopPropagation();openTfLightboxFromModalAtImg(${jsAttr(dateStr)},${jsAttr(tf)},${imgIdx})">${esc(tf)}</span>`);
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
  const titleEl = document.getElementById('day-modal-title');
  if (titleEl) titleEl.innerHTML = `${typeof icon === 'function' ? icon('calendar', 15) : ''}<span>${esc(dateStr)}</span>`;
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
  let html = `<div style="padding:14px 16px;background:var(--surface2);border:1px solid var(--hairline);border-radius:var(--radius-sm);margin-bottom:16px;">
    <div style="display:flex;align-items:center;gap:8px;margin-bottom:10px;">
      <span style="font-size:12.5px;font-weight:600;color:var(--text);">Day Color</span>
      <span style="font-size:11.5px;color:var(--text3);">· Tint calendar cell</span>
    </div>
    <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
      ${colorPresets.map(([bg, label, solid]) => {
        const isActive = customColor === bg;
        return `<button type="button" onclick="setCalendarDayColor('${dateStr}','${bg}')" style="display:flex;flex-direction:column;align-items:center;gap:4px;background:transparent;border:none;cursor:pointer;padding:0;" title="${label}">
          <div style="width:28px;height:28px;border-radius:7px;background:${bg};border:1.5px solid ${isActive ? solid : 'var(--border2)'};transition:border-color .15s ease;"></div>
          <span style="font-size:10px;font-weight:600;color:${isActive ? solid : 'var(--text3)'};">${label}</span>
        </button>`;
      }).join('')}
      <div style="width:1px;height:24px;background:var(--hairline);margin:0 4px;"></div>
      <button type="button" onclick="clearCalendarDayColor('${dateStr}')" style="display:flex;flex-direction:column;align-items:center;gap:4px;background:transparent;border:none;cursor:pointer;padding:0;" title="Remove color">
        <div style="width:28px;height:28px;border-radius:7px;border:1px dashed var(--border2);display:flex;align-items:center;justify-content:center;color:var(--text3);">${typeof icon === 'function' ? icon('x', 12) : '✕'}</div>
        <span style="font-size:10px;font-weight:600;color:var(--text3);">Clear</span>
      </button>
    </div>
  </div>`;
  if (log) {
    html += `<div style="background:var(--surface2);border:1px solid var(--hairline);border-radius:var(--radius-sm);padding:14px 16px;margin-bottom:16px">`;
    html += `<div style="display:flex;align-items:center;gap:7px;margin-bottom:8px;font-size:13px;font-weight:600;color:var(--text)">${typeof icon === 'function' ? icon('journal', 14) : ''}<span>Daily Log</span></div>`;
    if (log.generalNotes) html += `<p dir="auto" style="font-size:13.5px;color:var(--text2);line-height:1.6">${esc(log.generalNotes)}</p>`;
    const tfEntries = Object.entries(log.timeframeData || {}).filter(([,v]) => v.comment || (v.images && v.images.length));
    if (tfEntries.length) {
      html += `<div style="margin-top:10px;display:flex;gap:6px;flex-wrap:wrap">`;
      tfEntries.forEach(([tf, v]) => {
        const imgCount = (v.images || []).length;
        html += `<button type="button" class="trade-chart-pill" style="font-size:11.5px;padding:3px 9px;" onclick="openTfLightboxFromModal(${jsAttr(dateStr)},${jsAttr(tf)})">${esc(tf)}${imgCount ? ' · ' + imgCount + ' img' : ''}</button>`;
      });
      html += '</div>';
    }
    html += '</div>';
  }
  if (!dayTrades.length && !log) { html += '<div class="empty-state">No trades or journal entry recorded for this day.</div>'; }
  else if (dayTrades.length) {
    html += `<div class="table-wrap"><table class="mini-trades-table" style="width:100%"><thead><tr><th>Symbol</th><th>Direction</th><th class="num">Max %</th><th class="num">Result %</th><th>Result</th><th>Charts</th></tr></thead><tbody>${dayTrades.map(t => `<tr><td class="symbol">${esc(t.symbol)}</td><td><span class="badge ${t.direction === 'Long' ? 'badge-long' : 'badge-short'}">${esc(t.direction)}</span></td><td class="num">${t.rr != null && t.rr !== '' ? esc(t.rr) + '%' : '—'}</td><td class="num ${num(t.resultPct) >= 0 ? 'pnl-pos' : 'pnl-neg'}">${num(t.resultPct) >= 0 ? '+' : ''}${num(t.resultPct).toFixed(2)}%</td><td><span class="badge ${t.result === 'Win' ? 'badge-win' : t.result === 'BE' ? 'badge-be' : 'badge-loss'}">${esc(t.result)}</span></td><td>${buildChartPills(t, dateStr)}</td></tr>`).join('')}</tbody></table></div>`;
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
