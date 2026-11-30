// ============================================================
// CLOUD SYNC — images, trades, logs, tags, colours
//
// Images live in table `chart_images` (id = local key); trades / daily logs only
// carry the string keys.
//
// Deletion model (no schema changes needed):
//  • every id that is known to exist in the cloud is remembered locally
//    ("synced ids", scoped to the Supabase URL);
//  • deleting something locally deletes it in the cloud; if that fails (offline)
//    the delete is queued and retried on the next sync;
//  • on pull, anything we know was synced but is now gone from the cloud was deleted
//    on another device -> we offer to remove it here too (it is never resurrected).
// ============================================================
const CLOUD_IMG_TABLE = 'chart_images';
const _cloudImgKnown = new Set(); // keys we already know exist in the cloud (this session)
function resetCloudImageCache() { _cloudImgKnown.clear(); }
const PAGE_SIZE = 1000;           // Supabase returns max 1000 rows per request

// ── synced-id bookkeeping ───────────────────────────────────
function _syncedStoreKey() { return 'tp_synced_ids::' + (SUPABASE_URL || ''); }
function _loadSynced() { try { return JSON.parse(localStorage.getItem(_syncedStoreKey()) || '{}'); } catch (e) { return {}; } }
function _saveSynced(m) { try { localStorage.setItem(_syncedStoreKey(), JSON.stringify(m)); } catch (e) { console.warn('synced-ids save failed', e); } }
function markSynced(table, ids) {
  const list = [].concat(ids).filter(x => x != null);
  if (!list.length) return;
  const m = _loadSynced(); const t = m[table] || (m[table] = {});
  list.forEach(i => { t[i] = 1; });
  _saveSynced(m);
}
function unmarkSynced(table, ids) {
  const m = _loadSynced(); const t = m[table]; if (!t) return;
  [].concat(ids).forEach(i => { delete t[i]; });
  _saveSynced(m);
}
function isSynced(table, id) { const t = _loadSynced()[table]; return !!(t && t[id]); }

// ── pending deletes (queued while offline / failed) ─────────
function _pendingKey() { return 'tp_pending_deletes::' + (SUPABASE_URL || ''); }
function _loadPending() { try { return JSON.parse(localStorage.getItem(_pendingKey()) || '[]'); } catch (e) { return []; } }
function _savePending(list) { try { localStorage.setItem(_pendingKey(), JSON.stringify(list)); } catch (e) {} }
function _queueDelete(table, id, col) {
  const list = _loadPending();
  if (!list.some(p => p.table === table && p.id === id && (p.col || 'id') === (col || 'id'))) list.push({ table, id, col: col || 'id' });
  _savePending(list);
}
function pendingDeleteIds(table) { return new Set(_loadPending().filter(p => p.table === table && (p.col || 'id') === 'id').map(p => p.id)); }

let _flushPendingPromise = null;
async function flushPendingDeletes(addLog) {
  if (!supabaseClient) return 0;
  if (_flushPendingPromise) return _flushPendingPromise;
  _flushPendingPromise = (async () => {
    const list = _loadPending(); if (!list.length) return 0;
    const left = []; let done = 0;
    for (const p of list) {
      try {
        const { error } = await supabaseClient.from(p.table).delete().eq(p.col || 'id', p.id);
        if (error) throw error;
        if ((p.col || 'id') === 'id') unmarkSynced(p.table, p.id);
        if (p.table === CLOUD_IMG_TABLE) _cloudImgKnown.delete(p.id);
        done++;
      } catch (e) { left.push(p); }
    }
    const latest = _loadPending();
    const sentOrTried = new Set(list.map(p => p.table + '::' + (p.col || 'id') + '::' + p.id));
    const newlyQueued = latest.filter(p => !sentOrTried.has(p.table + '::' + (p.col || 'id') + '::' + p.id));
    _savePending([...left, ...newlyQueued]);
    if (addLog && (done || left.length)) addLog(`🗑️ Pending deletes: ${done} sent${left.length ? ', ' + left.length + ' still queued' : ''}`);
    return done;
  })();
  try { return await _flushPendingPromise; } finally { _flushPendingPromise = null; }
}
window.addEventListener('online', () => { flushPendingDeletes(); });
setTimeout(() => { flushPendingDeletes(); }, 3000);

// ── helpers ─────────────────────────────────────────────────
function collectImageKeys(obj) { // obj = trade.charts or log.timeframeData
  const keys = [];
  Object.values(obj || {}).forEach(e => {
    ((e && e.images) || []).forEach(k => { if (typeof k === 'string' && !k.startsWith('data:')) keys.push(k); });
  });
  return keys;
}

// Every image key referenced by a whole strategy profile (trades + its daily logs).
function collectAccountImageKeys(accountId) {
  const keys = [];
  const ac = accounts.find(a => a.id === accountId);
  if (ac) (ac.trades || []).forEach(t => keys.push(...collectImageKeys(t.charts)));
  Object.values(dailyLogs).forEach(l => { if (l.accountId === accountId) keys.push(...collectImageKeys(l.timeframeData)); });
  return keys;
}

// One place that turns a local trade into a cloud row.
function tradeToRow(t, accountId, charts) {
  return {
    id: t.id, account_id: accountId, symbol: t.symbol, date: t.date, direction: t.direction,
    result_pct: t.resultPct, result: t.result,
    rr: t.rr != null ? t.rr : null, lots: t.lots != null ? t.lots : null,
    session: t.session, notes: t.notes || '', tags: t.tags || [], charts: charts || {}
  };
}

async function fetchAllRows(table, columns, pageSize) {
  const out = [];
  const size = pageSize || PAGE_SIZE;
  for (let from = 0; ; from += size) {
    const { data, error } = await supabaseClient.from(table).select(columns || '*').order('id', { ascending: true }).range(from, from + size - 1);
    if (error) throw error;
    if (data && data.length) out.push(...data);
    if (!data || data.length < size) break;
  }
  return out;
}

async function upsertChunks(table, rows, size) {
  const step = size || 200;
  for (let i = 0; i < rows.length; i += step) {
    const { error } = await supabaseClient.from(table).upsert(rows.slice(i, i + step), { onConflict: 'id' });
    if (error) throw error;
  }
}

// ── images ──────────────────────────────────────────────────
async function uploadImagesToCloud(keys, addLog) {
  const res = { uploaded: 0, skipped: 0, failed: 0 };
  if (!supabaseClient) return res;
  const todo = [...new Set(keys)].filter(k => !_cloudImgKnown.has(k));
  if (!todo.length) return res;
  // 1) which ones are already in the cloud?
  for (let i = 0; i < todo.length; i += 50) {
    const chunk = todo.slice(i, i + 50);
    const { data, error } = await supabaseClient.from(CLOUD_IMG_TABLE).select('id').in('id', chunk);
    if (!error && data) data.forEach(r => _cloudImgKnown.add(r.id));
  }
  // 2) upload only the missing ones, one by one (keeps each request small)
  for (const key of todo) {
    if (_cloudImgKnown.has(key)) { res.skipped++; continue; }
    try {
      const dataUrl = await ImgStore.getDataUrl(key);
      if (!dataUrl) { res.failed++; if (addLog) addLog(`⚠️ Image not found locally: ${key}`); continue; }
      const { error } = await supabaseClient.from(CLOUD_IMG_TABLE).upsert({ id: key, data: dataUrl }, { onConflict: 'id' });
      if (error) throw error;
      _cloudImgKnown.add(key);
      res.uploaded++;
    } catch (e) {
      res.failed++;
      console.error('Image upload failed:', key, e);
      if (addLog) addLog(`❌ Image upload failed (${key}): ${e.message || e}`);
    }
  }
  return res;
}

async function downloadImagesFromCloud(keys, addLog) {
  const res = { downloaded: 0, missing: 0, failed: 0 };
  if (!supabaseClient) return res;
  const need = [];
  for (const k of new Set(keys)) { if (!(await ImgStore.has(k))) need.push(k); }
  let idx = 0;
  async function worker() {
    while (idx < need.length) {
      const key = need[idx++];
      try {
        const { data, error } = await supabaseClient.from(CLOUD_IMG_TABLE).select('data').eq('id', key).maybeSingle();
        if (error) throw error;
        if (!data || !data.data) { res.missing++; continue; }
        await ImgStore.put(key, data.data);
        _cloudImgKnown.add(key);
        res.downloaded++;
      } catch (e) {
        res.failed++;
        console.error('Image download failed:', key, e);
        if (addLog) addLog(`❌ Image download failed (${key}): ${e.message || e}`);
      }
    }
  }
  await Promise.all([worker(), worker(), worker()]);
  return res;
}

// Remove images from the cloud when the trade / log / strategy that owned them is deleted.
async function deleteImagesFromCloud(keys) {
  const list = [...new Set((keys || []).filter(k => typeof k === 'string' && !k.startsWith('data:')))];
  if (!list.length || !supabaseClient) return;
  for (let i = 0; i < list.length; i += 50) {
    const chunk = list.slice(i, i + 50);
    try {
      const { error } = await supabaseClient.from(CLOUD_IMG_TABLE).delete().in('id', chunk);
      if (error) throw error;
      chunk.forEach(k => _cloudImgKnown.delete(k));
    } catch (e) {
      console.error('Cloud image delete failed (queued):', e);
      chunk.forEach(k => _queueDelete(CLOUD_IMG_TABLE, k));
    }
  }
}

// Settings button: delete cloud images that nothing references any more (leftovers from older versions).
async function cleanupOrphanCloudImages() {
  if (!supabaseClient) { showToast('⚠️ Connect Supabase first in Settings'); return; }
  const log = document.getElementById('sync-log');
  const addLog = msg => { if (log) log.innerHTML += esc(msg) + '<br>'; };
  if (log) log.innerHTML = '';
  setSyncStatus('syncing', 'Scanning images...');
  try {
    addLog('🔎 Scanning cloud images…');
    const referenced = new Set();
    const addRefs = obj => collectImageKeys(obj).forEach(k => referenced.add(k));
    // what the cloud references …
    (await fetchAllRows('trades', 'id,charts')).forEach(r => addRefs(r.charts));
    (await fetchAllRows('daily_logs', 'id,timeframe_data')).forEach(r => addRefs(r.timeframe_data));
    // … and what this device references (not yet pushed items stay safe)
    accounts.forEach(ac => (ac.trades || []).forEach(t => addRefs(t.charts)));
    Object.values(dailyLogs).forEach(l => addRefs(l.timeframeData));
    const cloudIds = (await fetchAllRows(CLOUD_IMG_TABLE, 'id')).map(r => r.id);
    const orphans = cloudIds.filter(id => !referenced.has(id));
    addLog(`Cloud images: ${cloudIds.length}, referenced: ${cloudIds.length - orphans.length}, orphaned: ${orphans.length}`);
    setSyncStatus('connected', 'Connected');
    if (!orphans.length) { showToast('✅ No orphaned images'); return; }
    const ok = await showConfirm({ icon: '🧹', title: 'Delete orphaned images?', message: `${orphans.length} cloud image(s) are not used by any trade or journal entry. Delete them from the cloud? (Tip: pull from the cloud on every device first.)`, okLabel: 'Delete', okDanger: true });
    if (!ok) return;
    await deleteImagesFromCloud(orphans);
    addLog(`🧹 Deleted ${orphans.length} orphaned image(s)`);
    showToast('🧹 Orphaned images removed');
  } catch (e) {
    setSyncStatus('error', 'Error');
    addLog('❌ ' + (e.message || e));
  }
}

// ── delete helpers used by the UI ───────────────────────────
async function deleteLogFromCloud(logId, imageKeys) {
  await autoDelete('daily_logs', logId);
  await autoDelete('trade_image_links', logId, 'log_id');
  await deleteImagesFromCloud(imageKeys);
}

async function deleteAccountFromCloud(accountId, imageKeys) {
  await autoDelete('trades', accountId, 'account_id');
  await autoDelete('daily_logs', accountId, 'account_id');
  await autoDelete('trade_image_links', accountId, 'account_id');
  await autoDelete('calendar_day_colors', accountId, 'account_id');
  await autoDelete('accounts', accountId);
  await deleteImagesFromCloud(imageKeys);
}

// ── pull: apply deletions made on other devices ─────────────
async function applyRemoteDeletions({ table, cloudIds, local, remove, label, addLog }) {
  const gone = local.filter(it => isSynced(table, it.id) && !cloudIds.has(it.id));
  if (!gone.length) return 0;
  const ok = await showConfirm({
    icon: '☁️', title: 'Deleted on another device',
    message: `${gone.length} ${label} no longer exist in the cloud (deleted on another device or project). Remove them from this device too? Choose Keep to keep them and upload them again on the next push.`,
    okLabel: 'Remove here', okDanger: true
  });
  unmarkSynced(table, gone.map(g => g.id));
  if (!ok) { addLog(`↩️ Kept ${gone.length} ${label} that were deleted in the cloud`); return 0; }
  for (const it of gone) await remove(it);
  addLog(`🗑️ Removed ${gone.length} ${label} deleted on another device`);
  return gone.length;
}

// ── full push ───────────────────────────────────────────────
async function syncToSupabase() {
  if (!supabaseClient) { showToast('⚠️ Connect Supabase first in Settings'); return; }
  const log = document.getElementById('sync-log');
  if (log) log.innerHTML = '';
  const addLog = msg => { if (log) log.innerHTML += esc(msg) + '<br>'; };

  setSyncStatus('syncing', 'Syncing...');
  addLog('⬆️ Starting push to cloud...');

  try {
    await flushPendingDeletes(addLog);

    // Strategy profiles
    const acRows = accounts.map(ac => ({ id: ac.id, name: ac.name, color: ac.color || '#4f8cff' }));
    await upsertChunks('accounts', acRows);
    markSynced('accounts', acRows.map(r => r.id));
    addLog(`✅ Strategy profiles: ${accounts.length} synced`);

    // Images first (add-only here; deletes happen when the owner is deleted)
    let imgFailed = 0;
    {
      const imgKeys = [];
      for (const ac of accounts) for (const t of (ac.trades || [])) imgKeys.push(...collectImageKeys(t.charts));
      for (const l of Object.values(dailyLogs)) imgKeys.push(...collectImageKeys(l.timeframeData));
      const r = await uploadImagesToCloud(imgKeys, addLog);
      imgFailed = r.failed;
      addLog(`🖼️ Images: ${r.uploaded} uploaded, ${r.skipped} already in cloud${r.failed ? ', ❌ ' + r.failed + ' failed' : ''}`);
    }

    // Trades
    const allTrades = [];
    for (const ac of accounts) {
      for (const t of (ac.trades || [])) {
        allTrades.push(tradeToRow(t, ac.id, await serializeImagesInCharts(t.charts)));
      }
    }
    await upsertChunks('trades', allTrades, 100);
    markSynced('trades', allTrades.map(r => r.id));
    addLog(`✅ Trades: ${allTrades.length} synced`);

    // Daily logs
    const logsArr = Object.values(dailyLogs);
    const logRows = await Promise.all(logsArr.map(async l => ({
      id: l.id, account_id: l.accountId, date: l.date, rating: l.rating || 3,
      general_notes: l.generalNotes || '',
      timeframe_data: await serializeImagesInTfData(l.timeframeData)
    })));
    await upsertChunks('daily_logs', logRows, 50);
    markSynced('daily_logs', logRows.map(r => r.id));
    addLog(`✅ Daily Logs: ${logsArr.length} synced`);

    // Image-trade links (also removes stale rows)
    await syncAllImageTradeLinks(logsArr);
    addLog('✅ Image-trade links synced');

    // Tags
    await syncAllTagsToSupabase();
    addLog('✅ Tags synced');

    // Calendar colours
    const colorRows = [];
    Object.entries(calendarDayColors).forEach(([accountId, days]) => {
      Object.entries(days).forEach(([date, color]) => {
        colorRows.push({ id: accountId + '_' + date, account_id: accountId, date, color });
      });
    });
    await upsertChunks('calendar_day_colors', colorRows);
    markSynced('calendar_day_colors', colorRows.map(r => r.id));
    addLog(`✅ Calendar colors: ${colorRows.length} synced`);

    if (imgFailed) {
      setSyncStatus('error', 'Synced with image errors');
      addLog(`⚠️ Data pushed, but ${imgFailed} image(s) failed to upload.`);
      showToast(`⚠️ Data synced, but ${imgFailed} image(s) failed to upload`);
    } else {
      setSyncStatus('connected', 'Synced');
      addLog('🎉 All data pushed successfully!');
      showToast('✅ All data synced to Supabase!');
    }
  } catch (e) {
    setSyncStatus('error', 'Sync error');
    addLog(`❌ Error: ${e.message}`);
    showToast('❌ Sync failed: ' + e.message);
  }
}

// ── full pull ───────────────────────────────────────────────
async function pullFromSupabase() {
  if (!supabaseClient) { showToast('⚠️ Connect Supabase first in Settings'); return; }
  const log = document.getElementById('sync-log');
  if (log) log.innerHTML = '';
  const addLog = msg => { if (log) log.innerHTML += esc(msg) + '<br>'; };
  setSyncStatus('syncing', 'Pulling...');
  addLog('⬇️ Pulling from cloud...');
  try {
    await Persist.snapshot('before pull');   // a pull can overwrite local edits — keep a way back
    await flushPendingDeletes(addLog);

    // Fetch EVERYTHING first (paged). If any request fails we stop before touching local data.
    const acData  = await fetchAllRows('accounts');
    const tData   = await fetchAllRows('trades');
    const lData   = await fetchAllRows('daily_logs');
    const tagData = await fetchAllRows('tags');
    const cData   = await fetchAllRows('calendar_day_colors');

    const pendAccounts = pendingDeleteIds('accounts');
    const pendTrades = pendingDeleteIds('trades');
    const pendLogs = pendingDeleteIds('daily_logs');
    const pendTags = pendingDeleteIds('tags');
    const pendColors = pendingDeleteIds('calendar_day_colors');

    // ── Strategy profiles (merge) ──
    for (const a of acData) {
      if (pendAccounts.has(a.id)) continue;
      const ex = accounts.find(x => x.id === a.id);
      if (ex) { ex.name = a.name; ex.color = safeColor(a.color); }
      else accounts.push({ id: a.id, name: a.name, color: safeColor(a.color), trades: [] });
    }
    markSynced('accounts', acData.map(a => a.id));
    addLog(`✅ Strategy profiles: ${acData.length} loaded`);

    // ── Trades (merge by id) ──
    const pulledKeys = [];
    tData.sort((a, b) => String(b.date).localeCompare(String(a.date)));
    for (const t of tData) {
      if (pendTrades.has(t.id)) continue; // deleted here, delete still queued
      const ac = accounts.find(a => a.id === t.account_id);
      if (!ac) continue;
      const charts = await deserializeImagesInCharts(t.charts || {}, `trade_${t.id}`);
      pulledKeys.push(...collectImageKeys(charts));
      const trade = { id: t.id, symbol: t.symbol, date: t.date, direction: t.direction, resultPct: num(t.result_pct), result: t.result, rr: t.rr, lots: t.lots, session: t.session, notes: t.notes || '', tags: t.tags || [], charts };
      if (!ac.trades) ac.trades = [];
      const i = ac.trades.findIndex(x => x.id === t.id);
      if (i !== -1) ac.trades[i] = trade; else ac.trades.push(trade);
    }
    const cloudTradeIds = new Set(tData.map(t => t.id));
    markSynced('trades', [...cloudTradeIds]);
    addLog(`✅ Trades: ${tData.length} loaded`);

    // ── Daily logs (merge by id) ──
    for (const l of lData) {
      if (pendLogs.has(l.id)) continue;
      let tfData = l.timeframe_data || {};
      Object.keys(tfData).forEach(tf => {
        if (tfData[tf].img && !tfData[tf].images) { tfData[tf].images = [tfData[tf].img]; delete tfData[tf].img; }
      });
      tfData = await deserializeImagesInTfData(tfData, `log_${l.id}`);
      pulledKeys.push(...collectImageKeys(tfData));
      dailyLogs[l.date + '_' + l.account_id] = { id: l.id, accountId: l.account_id, date: l.date, rating: l.rating, generalNotes: l.general_notes || '', timeframeData: tfData };
    }
    const cloudLogIds = new Set(lData.map(l => l.id));
    markSynced('daily_logs', [...cloudLogIds]);
    addLog(`✅ Daily Logs: ${lData.length} loaded`);

    // ── Images this device doesn't have yet ──
    let pullImgFailed = 0;
    {
      const r = await downloadImagesFromCloud(pulledKeys, addLog);
      pullImgFailed = r.failed;
      addLog(`🖼️ Images: ${r.downloaded} downloaded${r.missing ? ', ⚠️ ' + r.missing + ' not found in cloud (push from the original device)' : ''}${r.failed ? ', ❌ ' + r.failed + ' failed' : ''}`);
    }

    // ── Calendar colours ──
    const cloudColorIds = new Set(cData.map(c => c.id));
    cData.forEach(c => {
      if (pendColors.has(c.id)) return;
      if (!calendarDayColors[c.account_id]) calendarDayColors[c.account_id] = {};
      calendarDayColors[c.account_id][c.date] = c.color;
    });
    markSynced('calendar_day_colors', [...cloudColorIds]);
    addLog(`✅ Calendar colors: ${cData.length} loaded`);

    // ── Tags ──
    const cloudTagNames = new Set(tagData.map(t => t.name).filter(t => t && !pendTags.has(t)));
    saveAllTags([...new Set([...getAllTags(), ...cloudTagNames])]);
    markSynced('tags', [...cloudTagNames]);
    addLog(`✅ Tags: ${tagData.length} loaded`);

    // ── Things deleted on another device ──
    const removeTradeLocal = async it => {
      const ac = accounts.find(a => a.id === it.accountId);
      if (ac) ac.trades = (ac.trades || []).filter(x => x.id !== it.id);
      for (const k of collectImageKeys(it.charts)) await ImgStore.del(k);
    };
    await applyRemoteDeletions({
      table: 'trades', cloudIds: cloudTradeIds, label: 'trade(s)', addLog, remove: removeTradeLocal,
      local: accounts.flatMap(ac => (ac.trades || []).map(t => ({ id: t.id, accountId: ac.id, charts: t.charts })))
    });
    await applyRemoteDeletions({
      table: 'daily_logs', cloudIds: cloudLogIds, label: 'journal day(s)', addLog,
      local: Object.entries(dailyLogs).map(([key, l]) => ({ id: l.id, key, tf: l.timeframeData })),
      remove: async it => { for (const k of collectImageKeys(it.tf)) await ImgStore.del(k); delete dailyLogs[it.key]; }
    });
    const colorLocal = [];
    Object.entries(calendarDayColors).forEach(([accId, days]) => Object.keys(days).forEach(d => colorLocal.push({ id: accId + '_' + d, accId, d })));
    await applyRemoteDeletions({
      table: 'calendar_day_colors', cloudIds: cloudColorIds, label: 'calendar colour(s)', addLog, local: colorLocal,
      remove: async it => { if (calendarDayColors[it.accId]) { delete calendarDayColors[it.accId][it.d]; if (!Object.keys(calendarDayColors[it.accId]).length) delete calendarDayColors[it.accId]; } }
    });
    await applyRemoteDeletions({
      table: 'tags', cloudIds: cloudTagNames, label: 'tag(s)', addLog,
      local: getAllTags().map(name => ({ id: name })),
      remove: async it => { saveAllTags(getAllTags().filter(t => t !== it.id)); }
    });
    // strategy profiles: only when completely empty here (nothing local-only would be lost)
    await applyRemoteDeletions({
      table: 'accounts', cloudIds: new Set(acData.map(a => a.id)), label: 'strategy profile(s)', addLog,
      local: accounts.filter(ac => accounts.length > 1 && !(ac.trades || []).length && !Object.values(dailyLogs).some(l => l.accountId === ac.id)).map(ac => ({ id: ac.id })),
      remove: async it => { accounts = accounts.filter(a => a.id !== it.id); delete calendarDayColors[it.id]; }
    });

    saveAccounts();
    saveDailyLogsLocal();
    saveCalendarDayColors();

    if (pullImgFailed) {
      setSyncStatus('error', 'Pulled with image errors');
      addLog(`⚠️ Data pulled, but ${pullImgFailed} image(s) failed to download.`);
      showToast(`⚠️ Data pulled, but ${pullImgFailed} image(s) failed to download`);
    } else {
      setSyncStatus('connected', 'Synced');
      addLog('🎉 All data pulled successfully!');
      showToast('✅ Data pulled from Supabase!');
    }
    if (!accounts.some(a => a.id === currentAccountId)) currentAccountId = accounts[0]?.id || 'default';
    Persist.set('tp_current_strategy_id', currentAccountId);
    renderStrategySwitcher();
    refreshAll();
  } catch (e) {
    setSyncStatus('error', 'Error');
    addLog(`❌ Error: ${e.message}`);
    showToast('❌ Pull failed: ' + e.message);
  }
}

// ── incremental sync ────────────────────────────────────────
async function autoSync(table, data) {
  if (!supabaseClient) return;
  try {
    setSyncStatus('syncing', 'Saving...');
    const { error } = await supabaseClient.from(table).upsert(data, { onConflict: 'id' });
    if (error) throw error;
    markSynced(table, data.id);
    setSyncStatus('connected', 'Saved ✓', 2000);
  } catch (e) {
    setSyncStatus('error', 'Sync error');
    console.error('Auto-sync error:', e);
  }
}

// Delete rows in the cloud. By default by `id`; pass col to delete by another column.
// A failed delete is queued and retried, so it can never silently come back.
async function autoDelete(table, id, col) {
  if (!supabaseClient) {
    // Supabase configured but not connected right now (offline / bad init): queue it. Never configured: nothing to delete.
    if (SUPABASE_URL && ((col || 'id') !== 'id' || isSynced(table, id))) _queueDelete(table, id, col);
    return;
  }
  try {
    const { error } = await supabaseClient.from(table).delete().eq(col || 'id', id);
    if (error) throw error;
    if (!col || col === 'id') unmarkSynced(table, id);
  } catch (e) {
    console.error('Auto-delete error (queued):', e);
    _queueDelete(table, id, col);
  }
}

// ── tags ────────────────────────────────────────────────────
async function syncTagsToSupabase(tags) {
  if (!supabaseClient || !tags || !tags.length) return;
  try {
    const rows = tags.map(tag => ({ id: tag, name: tag }));
    const { error } = await supabaseClient.from('tags').upsert(rows, { onConflict: 'id' });
    if (error) throw error;
    markSynced('tags', tags);
  } catch (e) { console.error('Tag sync error:', e); }
}

async function syncAllTagsToSupabase() {
  if (!supabaseClient) return;
  await syncTagsToSupabase(getAllTags());
}

// ── image ↔ trade links (auxiliary table; the links themselves also live in timeframe_data) ──
function _linkRowsForLog(logId, date, accountId, timeframeData) {
  const rows = [];
  Object.entries(timeframeData || {}).forEach(([tf, entry]) => {
    (entry.imageLinks || []).forEach((tradeId, imgIdx) => {
      if (tradeId) rows.push({ id: logId + '_' + tf + '_' + imgIdx, log_id: logId, account_id: accountId, date, timeframe: tf, image_index: imgIdx, trade_id: tradeId });
    });
  });
  return rows;
}

async function _deleteStaleLinks(logIds, wantIds) {
  for (let i = 0; i < logIds.length; i += 20) {
    const { data, error } = await supabaseClient.from('trade_image_links').select('id').in('log_id', logIds.slice(i, i + 20));
    if (error) throw error;
    const stale = (data || []).map(r => r.id).filter(id => !wantIds.has(id));
    for (let j = 0; j < stale.length; j += 50) {
      const { error: dErr } = await supabaseClient.from('trade_image_links').delete().in('id', stale.slice(j, j + 50));
      if (dErr) throw dErr;
    }
  }
}

async function syncImageTradeLinks(logId, date, accountId, timeframeData) {
  if (!supabaseClient || !timeframeData) return;
  try {
    const rows = _linkRowsForLog(logId, date, accountId, timeframeData);
    if (rows.length) await upsertChunks('trade_image_links', rows);
    await _deleteStaleLinks([logId], new Set(rows.map(r => r.id)));
  } catch (e) { console.error('Image-trade link sync error:', e); }
}

async function syncAllImageTradeLinks(logs) {
  if (!supabaseClient) return;
  const rows = [];
  logs.forEach(l => rows.push(..._linkRowsForLog(l.id, l.date, l.accountId, l.timeframeData)));
  if (rows.length) await upsertChunks('trade_image_links', rows);
  await _deleteStaleLinks(logs.map(l => l.id), new Set(rows.map(r => r.id)));
}

// ── daily log autosave ──────────────────────────────────────
async function autoSyncLog(log) {
  if (!supabaseClient || !log) return;
  try {
    setSyncStatus('syncing', 'Saving...');
    const tfData = await serializeImagesInTfData(log.timeframeData);
    const row = {
      id: log.id, account_id: log.accountId, date: log.date, rating: log.rating || 3,
      general_notes: log.generalNotes || '', timeframe_data: tfData
    };
    const { error } = await supabaseClient.from('daily_logs').upsert(row, { onConflict: 'id' });
    if (error) throw error;
    markSynced('daily_logs', log.id);
    await syncImageTradeLinks(log.id, log.date, log.accountId, log.timeframeData);
    setSyncStatus('connected', 'Saved \u2713', 2000);
  } catch (e) {
    setSyncStatus('error', 'Sync error');
    console.error('Auto-sync log error:', e);
  }
}
