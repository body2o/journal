// ============================================================
// TRADE MODAL
// ============================================================
// Image keys that belonged to the trade when the modal opened. Removing one of these
// inside the modal only takes effect on Save — Cancel must never destroy existing charts.
let _origChartKeys = new Set();
let _modalSaved = false;
let _modalSessionId = 0;

function openModal(id) {
  _modalSessionId++;
  editingId = id || null; pendingCharts = {}; currentChartTab = 'Weekly';
  _origChartKeys = new Set(); _modalSaved = false;
  const tagInp = document.getElementById('modal-tag-input');
  if (tagInp) tagInp.value = '';
  if (!id) {
    document.getElementById('f-symbol').value = '';
    document.getElementById('f-result-pct').value = '';
    document.getElementById('f-rr').value = '';
    document.getElementById('f-lots').value = '';
    document.getElementById('f-notes').value = '';
    document.getElementById('f-session').value = 'New York';
    document.getElementById('trade-chart-comment').value = '';
    setDir('Long');
    clearTagInput('modal');
    renderModalTagSuggestions();
    if (typeof loadModalDiscipline === 'function') loadModalDiscipline(null);
    const now = new Date();
    // prefill with current log date if on daily log page
    if (currentPage === 'dailylog') {
      document.getElementById('f-date').value = currentLogDate + 'T' + pad2(now.getHours()) + ':' + pad2(now.getMinutes());
    } else {
      document.getElementById('f-date').value = localDateTimeStr(now);
    }
  } else {
    const t = getTrades().find(x => x.id === id);
    if (t) {
      document.getElementById('f-symbol').value = t.symbol;
      document.getElementById('f-date').value = t.date.slice(0,16);
      setDir(t.direction);
      document.getElementById('f-result-pct').value = t.resultPct != null ? t.resultPct : '';
      document.getElementById('f-rr').value = t.rr != null ? t.rr : '';
      document.getElementById('f-lots').value = t.lots != null ? t.lots : '';
      document.getElementById('f-notes').value = t.notes || '';
      document.getElementById('f-session').value = t.session || 'New York';
      setModalTradeTags(t.tags || []);
      renderModalTagSuggestions();
      if (typeof loadModalDiscipline === 'function') loadModalDiscipline(t);
      // Convert old format if needed
      pendingCharts = t.charts ? JSON.parse(JSON.stringify(t.charts)) : {};
      _origChartKeys = new Set(collectImageKeys(t.charts));
      Object.keys(pendingCharts).forEach(tf => {
        if (pendingCharts[tf].dataUrl && !pendingCharts[tf].images) {
          pendingCharts[tf].images = [pendingCharts[tf].dataUrl];
          delete pendingCharts[tf].dataUrl;
        }
      });
    }
  }
  document.querySelectorAll('#chartTabs .chart-tab-btn').forEach((b,i) => b.classList.toggle('active', i === 0));
  renderChartUploadArea();
  safeClass('trade-modal','add','open');
}
function closeModal() {
  _modalSessionId++;
  safeClass('trade-modal','remove','open');
  if (!_modalSaved) {
    // Cancelled: throw away images that were added during this session; originals stay untouched.
    Object.values(pendingCharts).forEach(entry => (entry.images || []).forEach(k => { if (!_origChartKeys.has(k)) ImgStore.del(k); }));
  }
  _modalSaved = false; _origChartKeys = new Set();
  editingId = null;
  pendingCharts = {};
}
function setDir(d) { selectedDir = d; safeClass('dir-long','toggle','active', d === 'Long'); safeClass('dir-short','toggle','active', d === 'Short'); }

async function saveTrade() {
  saveTradeChartComment();
  if (typeof flushPendingLogSave === 'function') flushPendingLogSave();
  const symbol = document.getElementById('f-symbol').value.trim().toUpperCase();
  const date = document.getElementById('f-date').value;
  const resultPct = parseFloat(document.getElementById('f-result-pct').value);
  const rr = parseFloat(document.getElementById('f-rr').value);
  const lots = parseFloat(document.getElementById('f-lots').value);
  if (!symbol || !date || isNaN(resultPct)) { showToast('Symbol, Date & Result % are required'); return; }
  const result = calcResult(resultPct);
  const ac = getCurrentAccount(); if (!ac.trades) ac.trades = [];
  const prev = editingId ? ac.trades.find(x => x.id === editingId) : null;
  const trade = {
    id: editingId || newId('tr'),
    symbol,
    date,
    direction: selectedDir,
    resultPct,
    result,
    rr: isNaN(rr) ? null : rr,
    lots: isNaN(lots) ? null : lots,
    session: document.getElementById('f-session').value,
    notes: document.getElementById('f-notes').value.trim(),
    tags: getModalTradeTags(),
    checklist: typeof getModalChecklistSnapshot === 'function' ? getModalChecklistSnapshot() : (prev ? prev.checklist || null : null),
    emotions: typeof getModalSelectedEmotions === 'function' ? getModalSelectedEmotions() : (prev ? prev.emotions || [] : []),
    charts: { ...pendingCharts }
  };
  if (prev && prev.confirmations && prev.confirmations.length) trade.confirmations = prev.confirmations;
  if (editingId) { const idx = ac.trades.findIndex(x => x.id === editingId); if (idx !== -1) ac.trades[idx] = trade; else ac.trades.unshift(trade); }
  else { ac.trades.unshift(trade); }

  // Images the user removed from an existing trade are deleted now (locally + in the cloud).
  const keptKeys = new Set(collectImageKeys(trade.charts));
  const removedKeys = [..._origChartKeys].filter(k => !keptKeys.has(k));

  saveAccounts();
  _modalSaved = true;
  closeModal(); refreshAll();
  const resultLabel = result === 'Win' ? 'Trade saved (Win)' : result === 'BE' ? 'Trade saved (BE)' : 'Trade saved';
  showToast(resultLabel);

  for (const k of removedKeys) { try { await ImgStore.del(k); } catch (e) {} }
  await deleteImagesFromCloud(removedKeys);

  // auto-sync trade — includes tags, result (BE/Win/Loss), charts
  const serializedCharts = await serializeImagesInCharts(trade.charts);
  await autoSync('trades', tradeToRow(trade, currentAccountId, serializedCharts));
  // sync trade tags to the global tags registry table
  if (trade.tags && trade.tags.length) {
    await syncTagsToSupabase(trade.tags);
  }
}
async function deleteTrade(id) {
  const ac = getCurrentAccount();
  const trade = ac.trades.find(x => x.id === id);
  const symbol = trade ? trade.symbol : 'this trade';
  const confirmed = await showConfirm({
    icon: '🗑️',
    title: 'Delete Trade?',
    message: 'Permanently delete the trade for ' + symbol + '? This cannot be undone.',
    okLabel: 'Delete',
    okDanger: true
  });
  if (!confirmed) return;
  const imageKeys = trade ? collectImageKeys(trade.charts) : [];
  for (const key of imageKeys) { await ImgStore.del(key); }

  // Journal images that were linked to this trade must not point at a trade that no longer exists.
  const touchedLogs = [];
  Object.values(dailyLogs).forEach(l => {
    if (l.accountId !== currentAccountId) return;
    Object.values(l.timeframeData || {}).forEach(e => (e.imageLinks || []).forEach((linked, i) => {
      if (linked === id) { e.imageLinks[i] = null; if (!touchedLogs.includes(l)) touchedLogs.push(l); }
    }));
  });
  if (touchedLogs.length) saveDailyLogsLocal();

  ac.trades = ac.trades.filter(x => x.id !== id);
  saveAccounts(); refreshAll(); showToast('Trade deleted');
  await autoDelete('trades', id);
  await deleteImagesFromCloud(imageKeys);
  for (const l of touchedLogs) await autoSyncLog(l);
}
