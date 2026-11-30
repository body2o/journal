async function openTfLightbox(tf, startIdx = 0) {
  const log = getCurrentLog();
  if (!log || !log.timeframeData) return;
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
  if (!allImages.length) return;
  let startGlobalIdx = 0;
  for (let i = 0; i < allImages.length; i++) {
    if (allImages[i].tf === tf && allImages[i].localIdx === startIdx) { startGlobalIdx = i; break; }
  }
  currentLightboxImages = allImages;
  currentLightboxIndex = startGlobalIdx;
  resetLbTransform();
  updateLightbox();
  safeClass('lightbox', 'add', 'open');
}

function renderDayTrades() {
  const list = document.getElementById('dayTradesList');
  if (!list) return;
  const allTrades = getTrades().filter(t => t.date && t.date.slice(0,10) === currentLogDate);

  updateDayStats(allTrades);

  let html = '';

  // ── Closed trades ────────────────────────────────────────────────────────
  if (!allTrades.length) {
    html = `<div style="text-align:center;padding:24px;color:var(--text3);font-size:13px;">No trades logged for this day.</div>`;
  } else {
    html += allTrades.map(t => {
      const pct = num(t.resultPct);
      const isWin = pct > 0;
      const isBE = t.result === 'BE';
      const pctColor  = isBE ? 'var(--text2)' : isWin ? 'var(--green)' : 'var(--red)';
      const dirIcon = typeof icon === 'function' ? icon(t.direction === 'Long' ? 'arrowUpRight' : 'arrowDownRight', 11) : '';
      const editIcon = typeof icon === 'function' ? icon('edit', 14) : 'Edit';
      const trashIcon = typeof icon === 'function' ? icon('trash', 14) : 'Delete';
      const metaParts = [];
      if (t.rr != null && t.rr !== '') metaParts.push('Max ' + esc(t.rr) + '%');
      if (t.session) metaParts.push(esc(t.session));
      if (typeof formatDisciplineMeta === 'function') {
        metaParts.push(...formatDisciplineMeta(t));
      }
      return `<div class="day-trade-card">
        <div>
          <div class="day-trade-symbol">${esc(t.symbol)}</div>
          <span class="badge ${t.direction === 'Long' ? 'badge-long' : 'badge-short'}" style="margin-top:4px;display:inline-flex;">${dirIcon}${esc(t.direction)}</span>
        </div>
        <div class="day-trade-info">
          <div>
            <div class="day-trade-pct" style="color:${pctColor}">${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%</div>
            ${metaParts.length ? `<div class="trade-meta-inline">${metaParts.join(' <span class="meta-sep">·</span> ')}</div>` : ''}
          </div>
          ${t.notes ? `<div dir="auto" style="color:var(--text2);font-size:12.5px;flex:1;">${esc(t.notes)}</div>` : ''}
          ${t.confirmations && t.confirmations.length ? `<div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:2px;width:100%;">${t.confirmations.map(c => `<span class="badge badge-be">${esc(c)}</span>`).join('')}</div>` : ''}
          ${t.tags && t.tags.length ? `<div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:4px;width:100%;">${t.tags.map(tag => `<span class="tag-chip tag-color-${getTagColorIndex(tag)}">${esc(tag)}</span>`).join('')}</div>` : ''}
        </div>
        <div class="action-btns">
          <button type="button" class="action-btn" onclick="openModal(${jsAttr(t.id)})" title="Edit trade" aria-label="Edit ${esc(t.symbol)}">${editIcon}</button>
          <button type="button" class="action-btn danger" onclick="deleteTrade(${jsAttr(t.id)})" title="Delete trade" aria-label="Delete ${esc(t.symbol)}">${trashIcon}</button>
        </div>
      </div>`;
    }).join('');
  }

  list.innerHTML = html;
}

let inlineTradeDir = 'Long';
function resetInlineTradeForm() {
  inlineTradeDir = 'Long';
  const s = document.getElementById('it-symbol'); if(s){s.value='';s.focus();}
  const p = document.getElementById('it-pct'); if(p) p.value='';
  const r = document.getElementById('it-rr'); if(r) r.value='';
  const n = document.getElementById('it-notes'); if(n) n.value='';
  setInlineDir('Long');
  clearTagInput('it');
  if (typeof resetInlineDisciplineState === 'function') resetInlineDisciplineState();
}
function setInlineDir(dir) {
  inlineTradeDir = dir;
  const longBtn = document.getElementById('it-long-btn');
  const shortBtn = document.getElementById('it-short-btn');
  if (dir === 'Long') {
    longBtn.style.background = 'var(--green-bg)'; longBtn.style.borderColor = 'var(--green)'; longBtn.style.color = 'var(--green)';
    shortBtn.style.background = 'var(--surface)'; shortBtn.style.borderColor = 'var(--border)'; shortBtn.style.color = 'var(--text2)';
  } else {
    shortBtn.style.background = 'var(--red-bg)'; shortBtn.style.borderColor = 'var(--red)'; shortBtn.style.color = 'var(--red)';
    longBtn.style.background = 'var(--surface)'; longBtn.style.borderColor = 'var(--border)'; longBtn.style.color = 'var(--text2)';
  }
}
// ============================================================


async function saveInlineTrade() {
  const sym = document.getElementById('it-symbol').value.trim().toUpperCase();
  const pct = parseFloat(document.getElementById('it-pct').value);
  if (!sym) { showToast('Symbol is required'); return; }
  if (isNaN(pct)) { showToast('Result % is required'); return; }
  const rawRr = parseFloat(document.getElementById('it-rr').value);
  const rr = isNaN(rawRr) ? null : rawRr;
  const session = document.getElementById('it-session').value;
  const notes = document.getElementById('it-notes').value.trim();
  const result = calcResult(pct);
  const trade = {
    id: newId('tr'),
    symbol: sym,
    date: currentLogDate + 'T12:00:00',
    direction: inlineTradeDir,
    resultPct: pct,
    result,
    rr: rr != null ? rr : undefined,
    lots: undefined,
    session,
    notes,
    tags: getInlineTradeTags(),
    checklist: typeof getInlineChecklistSnapshot === 'function' ? getInlineChecklistSnapshot() : null,
    emotions: typeof getInlineSelectedEmotions === 'function' ? getInlineSelectedEmotions() : [],
    charts: {}
  };
  const ac = accounts.find(a => a.id === currentAccountId);
  if (!ac) { showToast('No strategy selected'); return; }
  if (!ac.trades) ac.trades = [];
  ac.trades.push(trade);
  saveAccounts();
  resetInlineTradeForm();
  renderDayTrades();
  showToast(trade.symbol + ' added');
  await autoSync('trades', tradeToRow(trade, currentAccountId, trade.charts));
  if (trade.tags && trade.tags.length) await syncTagsToSupabase(trade.tags);
}

function updateDayStats(trades) {
  if (!trades) trades = getTrades().filter(t => t.date && t.date.slice(0,10) === currentLogDate);
  const totalPct = trades.reduce((s, t) => s + (t.resultPct || 0), 0);
  const countEl = document.getElementById('day-trades-count');
  const pctEl = document.getElementById('day-total-pct');
  const adhEl = document.getElementById('day-adherence-pct');
  if (countEl) countEl.textContent = trades.length;
  if (pctEl) {
    if (trades.length === 0) { pctEl.textContent = '—'; pctEl.className = 'jnl-pill-val'; }
    else { pctEl.textContent = (totalPct >= 0 ? '+' : '') + totalPct.toFixed(2) + '%'; pctEl.className = 'jnl-pill-val ' + (totalPct >= 0 ? 'pnl-pos' : 'pnl-neg'); }
  }
  if (adhEl) {
    const adh = typeof Stats !== 'undefined' && Stats.calcAdherenceStats ? Stats.calcAdherenceStats(trades, 80) : null;
    if (!adh || adh.avgScore === null) {
      adhEl.textContent = '—';
      adhEl.className = 'jnl-pill-val';
      adhEl.title = 'No trades with a scored pre-trade checklist on this day';
    } else {
      const tier = typeof getAdherenceTier === 'function' ? getAdherenceTier(adh.avgScore, false) : 'none';
      adhEl.textContent = adh.avgScore + '%';
      adhEl.className = 'jnl-pill-val disc-' + tier;
      adhEl.title = `Average rule adherence across ${adh.scoredCount} scored trade${adh.scoredCount !== 1 ? 's' : ''}`;
    }
  }
}



let _renderChartSeq = 0;
async function renderChartUploadArea() {
  const seq = ++_renderChartSeq;
  const tf = currentChartTab;
  const existing = pendingCharts[tf];
  const commentEl = document.getElementById('trade-chart-comment');
  if (commentEl) commentEl.value = existing?.comment || '';
  const area = document.getElementById('chartUploadArea');
  if (!area) return;
  const tmp = document.createElement('div');
  await renderImageList(
    existing?.images || [],
    tmp,
    null,
    (idx) => removeTradeChartImg(tf, idx),
    (input) => handleTradeChartFile(input, tf)
  );
  if (seq !== _renderChartSeq) return;
  area.innerHTML = '';
  while (tmp.firstChild) area.appendChild(tmp.firstChild);
}
async function handleTradeChartFile(input, tf) {
  const files = Array.from(input.files || []).filter(f => f.type.startsWith('image/'));
  if (!files.length) return;
  input.value = '';
  input.onchange = null;
  const session = typeof _modalSessionId !== 'undefined' ? _modalSessionId : 0;
  for (const file of files) {
    await new Promise(resolve => {
      const reader = new FileReader();
      reader.onerror = () => resolve();
      reader.onload = async e => {
        const key = await storeImage(`trade_pending_${tf}`, e.target.result);
        if (key) {
          const modalOpen = document.getElementById('trade-modal')?.classList.contains('open');
          if ((typeof _modalSessionId !== 'undefined' && session !== _modalSessionId) || !modalOpen) {
            await ImgStore.del(key);
          } else {
            if (!pendingCharts[tf]) pendingCharts[tf] = { images: [], comment: '' };
            if (!pendingCharts[tf].images) pendingCharts[tf].images = [];
            pendingCharts[tf].images.push(key);
          }
        }
        resolve();
      };
      reader.readAsDataURL(file);
    });
  }
  if ((typeof _modalSessionId === 'undefined' || session === _modalSessionId) && document.getElementById('trade-modal')?.classList.contains('open')) {
    renderChartUploadArea();
  }
}
async function removeTradeChartImg(tf, index) {
  if (!pendingCharts[tf] || !pendingCharts[tf].images) return;
  const key = pendingCharts[tf].images[index];
  pendingCharts[tf].images.splice(index, 1);
  if (pendingCharts[tf].images.length === 0) {
    delete pendingCharts[tf].images;
    if (!pendingCharts[tf].comment) delete pendingCharts[tf];
  }
  // An image the trade already had is only deleted when the trade is saved (Cancel must keep it).
  // An image added during this editing session is not referenced anywhere yet, so delete it now.
  if (!_origChartKeys.has(key)) await ImgStore.del(key);
  renderChartUploadArea();
}
function saveTradeChartComment() {
  const tf = currentChartTab; const val = document.getElementById('trade-chart-comment')?.value || '';
  if (!pendingCharts[tf]) pendingCharts[tf] = { images: [], comment: val };
  else pendingCharts[tf].comment = val;
}

function switchChartTab(btn, tf) {
  currentChartTab = tf;
  document.querySelectorAll('#chartTabs .chart-tab-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  renderChartUploadArea();
}
