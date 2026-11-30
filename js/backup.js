// ============================================================
// BACKUP — export / import everything as one JSON file
//
//  • Download backup      : all local data (+ chart images, optional)
//  • Download cloud copy  : raw dump of every Supabase table (works even if this
//                           device is empty, so you can rebuild if the database is lost)
//  • Import               : merge into, or replace, what is on this device. Accepts both files.
//  • Safety copies        : the automatic snapshots from storage.js (list + restore)
// ============================================================
const BACKUP_FORMAT = 1;
const LAST_BACKUP_KEY = 'tp_last_backup';
const BACKUP_REMINDER_DAYS = 7;

function _stamp() { const d = new Date(); return localDateStr(d) + '_' + pad2(d.getHours()) + pad2(d.getMinutes()); }

function _download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

function _parseLocal() {
  const c = Persist.collect();
  const p = (k, f) => { try { return c.data[k] != null ? JSON.parse(c.data[k]) : f; } catch (e) { return f; } };
  return {
    accounts: p('tp_accounts', []),
    dailyLogs: p('tp_daily_logs', {}),
    calendarDayColors: p('tp_calendar_day_colors', {}),
    tags: p('tp_all_tags', []),
    customEmotions: p('tp_custom_emotions', []),
    currentAccountId: c.data.tp_current_strategy_id || null,
    settings: c.settings
  };
}

function _countsOf(d) {
  let trades = 0;
  (d.accounts || []).forEach(a => trades += (a.trades || []).length);
  return { strategies: (d.accounts || []).length, trades, journalDays: Object.keys(d.dailyLogs || {}).length, tags: (d.tags || []).length };
}

function _setBusy(id, busy, label) {
  const b = document.getElementById(id);
  if (!b) return;
  if (busy) { b.dataset.html = b.innerHTML; b.disabled = true; b.textContent = label || 'Working…'; }
  else { b.disabled = false; if (b.dataset.html) b.innerHTML = b.dataset.html; }
}

// ── export (local) ─────────────────────────────────────────
async function exportAllData() {
  const withImages = document.getElementById('backup-with-images')?.checked !== false;
  _setBusy('btn-export-all', true, 'Preparing…');
  try {
    const d = _parseLocal();
    const settings = d.settings; delete d.settings;
    const parts = [];
    let imgCount = 0, imgMissing = 0;
    parts.push('{"app":"bodys-trades","formatVersion":' + BACKUP_FORMAT +
      ',"exportedAt":' + JSON.stringify(new Date().toISOString()) +
      ',"includesImages":' + withImages +
      ',"counts":' + JSON.stringify(_countsOf(d)) +
      ',"data":' + JSON.stringify(d) +
      ',"settings":' + JSON.stringify(settings) +
      ',"images":{');
    if (withImages) {
      const keys = await ImgStore.allKeys();
      let first = true;
      for (const k of keys) {
        const url = await ImgStore.getDataUrl(String(k));
        if (!url) { imgMissing++; continue; }
        parts.push((first ? '' : ',') + JSON.stringify(String(k)) + ':' + JSON.stringify(url));
        first = false; imgCount++;
      }
    }
    parts.push('}}');
    const blob = new Blob(parts, { type: 'application/json' });
    _download(blob, 'bodys-trades-backup-' + _stamp() + '.json');
    Persist.set(LAST_BACKUP_KEY, String(Date.now()));
    renderBackupCard();
    showToast((imgMissing ? '⚠️ Backup downloaded (' : '✅ Backup downloaded (') + formatBytes(blob.size) + (withImages ? ', ' + imgCount + ' images' + (imgMissing ? ', ' + imgMissing + ' missing' : '') : ', no images') + ')');
  } catch (e) {
    console.error(e);
    showToast('❌ Backup failed: ' + (e.message || e));
  } finally { _setBusy('btn-export-all', false); }
}

// ── export (cloud) ─────────────────────────────────────────
const CLOUD_DUMP_TABLES = ['accounts', 'trades', 'daily_logs', 'tags', 'calendar_day_colors', 'trade_image_links'];

async function exportCloudData() {
  if (!supabaseClient) { showToast('⚠️ Connect Supabase first'); return; }
  const withImages = document.getElementById('backup-with-images')?.checked !== false;
  _setBusy('btn-export-cloud', true, 'Downloading…');
  setSyncStatus('syncing', 'Exporting cloud…');
  try {
    const tables = {};
    for (const t of CLOUD_DUMP_TABLES) {
      try { tables[t] = await fetchAllRows(t); }
      catch (e) { if (t === 'trade_image_links') tables[t] = []; else throw e; }
    }
    const parts = ['{"app":"bodys-trades-cloud","formatVersion":' + BACKUP_FORMAT +
      ',"exportedAt":' + JSON.stringify(new Date().toISOString()) +
      ',"includesImages":' + withImages +
      ',"tables":' + JSON.stringify(tables) + ',"images":{'];
    let n = 0;
    if (withImages) {
      const ids = (await fetchAllRows(CLOUD_IMG_TABLE, 'id')).map(r => r.id);
      for (let i = 0; i < ids.length; i += 20) {
        const { data, error } = await supabaseClient.from(CLOUD_IMG_TABLE).select('id,data').in('id', ids.slice(i, i + 20));
        if (error) throw error;
        (data || []).forEach(r => { parts.push((n ? ',' : '') + JSON.stringify(r.id) + ':' + JSON.stringify(r.data)); n++; });
        setSyncStatus('syncing', 'Images ' + Math.min(i + 20, ids.length) + '/' + ids.length);
      }
    }
    parts.push('}}');
    const blob = new Blob(parts, { type: 'application/json' });
    _download(blob, 'bodys-trades-cloud-' + _stamp() + '.json');
    setSyncStatus('connected', 'Connected');
    showToast('✅ Cloud copy downloaded (' + formatBytes(blob.size) + ')');
  } catch (e) {
    console.error(e);
    setSyncStatus('error', 'Export failed');
    showToast('❌ Cloud export failed: ' + (e.message || e));
  } finally { _setBusy('btn-export-cloud', false); }
}

// ── import ─────────────────────────────────────────────────
let _pendingImport = null;

function chooseImportFile() {
  const inp = document.getElementById('import-file');
  if (inp) { inp.value = ''; inp.click(); }
}

function _convertCloudDump(dump) {
  const t = dump.tables || {};
  const accounts = (t.accounts || []).map(a => ({ id: a.id, name: a.name, color: safeColor(a.color), trades: [] }));
  (t.trades || []).forEach(r => {
    const ac = accounts.find(a => a.id === r.account_id);
    if (!ac) return;
    ac.trades.push({ id: r.id, symbol: r.symbol, date: r.date, direction: r.direction, resultPct: num(r.result_pct),
      result: r.result, rr: r.rr, lots: r.lots, session: r.session, notes: r.notes || '', tags: r.tags || [], charts: r.charts || {} });
  });
  const dailyLogs = {};
  (t.daily_logs || []).forEach(l => {
    dailyLogs[l.date + '_' + l.account_id] = { id: l.id, accountId: l.account_id, date: l.date, rating: l.rating,
      generalNotes: l.general_notes || '', timeframeData: l.timeframe_data || {} };
  });
  const calendarDayColors = {};
  (t.calendar_day_colors || []).forEach(c => { (calendarDayColors[c.account_id] = calendarDayColors[c.account_id] || {})[c.date] = c.color; });
  return {
    app: 'bodys-trades', formatVersion: BACKUP_FORMAT, exportedAt: dump.exportedAt, includesImages: dump.includesImages,
    data: { accounts, dailyLogs, calendarDayColors, tags: (t.tags || []).map(x => x.name).filter(Boolean), currentAccountId: null },
    settings: {}, images: dump.images || {}, fromCloud: true
  };
}

async function handleImportFile(input) {
  const file = input.files && input.files[0];
  if (!file) return;
  try {
    const text = await file.text();
    let obj = JSON.parse(text);
    if (obj && obj.app === 'bodys-trades-cloud') obj = _convertCloudDump(obj);
    if (!obj || obj.app !== 'bodys-trades' || !obj.data || !Array.isArray(obj.data.accounts)) {
      showToast('❌ This is not a Body\'s Trades backup file');
      return;
    }
    if (obj.formatVersion > BACKUP_FORMAT) { showToast('❌ This backup was made by a newer version of the app'); return; }
    _pendingImport = obj;
    const c = _countsOf(obj.data);
    const imgN = Object.keys(obj.images || {}).length;
    document.getElementById('import-summary').innerHTML =
      `<div class="import-file">${esc(file.name)}</div>` +
      `<div class="import-grid">` +
      `<div><b>${c.strategies}</b><span>strategies</span></div>` +
      `<div><b>${c.trades}</b><span>trades</span></div>` +
      `<div><b>${c.journalDays}</b><span>journal days</span></div>` +
      `<div><b>${imgN}</b><span>images</span></div></div>` +
      `<div class="import-date">${obj.exportedAt ? 'Exported ' + esc(new Date(obj.exportedAt).toLocaleString()) : ''}${obj.fromCloud ? ' · cloud copy' : ''}</div>`;
    const modalEl = document.getElementById('import-modal');
    if (modalEl) { modalEl.dataset.source = 'file'; modalEl.classList.add('open'); }
  } catch (e) {
    console.error(e);
    showToast('❌ Could not read the file: ' + (e.message || e));
  }
}

function closeImportModal() {
  const modalEl = document.getElementById('import-modal');
  if (modalEl) { modalEl.classList.remove('open'); delete modalEl.dataset.source; }
  _pendingImport = null;
  if (typeof GoogleDriveSync !== 'undefined' && GoogleDriveSync.clearPendingPull) GoogleDriveSync.clearPendingPull();
  if (typeof LocalFolderSync !== 'undefined' && LocalFolderSync.clearPendingLoad) LocalFolderSync.clearPendingLoad();
}

function _mergeData(cur, inc) {
  const accounts = cur.accounts.map(a => ({ ...a, trades: [...(a.trades || [])] }));
  let addedTrades = 0;
  inc.accounts.forEach(ia => {
    const ex = accounts.find(a => a.id === ia.id);
    if (!ex) { accounts.push({ ...ia, trades: [...(ia.trades || [])] }); addedTrades += (ia.trades || []).length; return; }
    const have = new Set(ex.trades.map(t => t.id));
    (ia.trades || []).forEach(t => { if (!have.has(t.id)) { ex.trades.push(t); addedTrades++; } });
  });
  const dailyLogs = { ...cur.dailyLogs };
  let addedLogs = 0;
  Object.entries(inc.dailyLogs || {}).forEach(([k, v]) => { if (!dailyLogs[k]) { dailyLogs[k] = v; addedLogs++; } });
  const colors = JSON.parse(JSON.stringify(cur.calendarDayColors || {}));
  Object.entries(inc.calendarDayColors || {}).forEach(([acc, days]) => {
    colors[acc] = colors[acc] || {};
    Object.entries(days).forEach(([d, c]) => { if (!colors[acc][d]) colors[acc][d] = c; });
  });
  const tags = [...new Set([...(cur.tags || []), ...(inc.tags || [])])];
  const emoMap = new Map();
  [...(cur.customEmotions || []), ...(inc.customEmotions || [])].forEach(item => {
    if (!item || !item.label) return;
    const key = String(item.label).trim().toLowerCase();
    if (key && !emoMap.has(key)) emoMap.set(key, { label: String(item.label).trim(), group: item.group === 'risk' ? 'risk' : 'constructive' });
  });
  const customEmotions = [...emoMap.values()];
  return { accounts, dailyLogs, calendarDayColors: colors, tags, customEmotions, addedTrades, addedLogs };
}

async function confirmImport(mode) {
  const modalEl = document.getElementById('import-modal');
  if (modalEl && modalEl.dataset.source === 'gdrive' && typeof GoogleDriveSync !== 'undefined') {
    await GoogleDriveSync.applyPendingPull(mode);
    return;
  }
  if (modalEl && modalEl.dataset.source === 'localfolder' && typeof LocalFolderSync !== 'undefined') {
    await LocalFolderSync.applyPendingLoad(mode);
    return;
  }
  const obj = _pendingImport;
  if (!obj) return;
  const btns = document.querySelectorAll('#import-modal button');
  btns.forEach(b => b.disabled = true);
  try {
    await Persist.snapshot('before import');

    // 1) images first (nothing references them yet, so a failure here loses nothing)
    let imgDone = 0;
    const importedKeys = new Set();
    for (const [key, url] of Object.entries(obj.images || {})) {
      importedKeys.add(key);
      if (mode === 'merge' && await ImgStore.has(key)) continue;
      await ImgStore.put(key, url); imgDone++;
    }

    // 2) data — build every string first, write them, roll back if any write fails
    const cur = _parseLocal();
    let accounts, dailyLogs, colors, tags, customEmotions, summary;
    if (mode === 'replace') {
      accounts = obj.data.accounts; dailyLogs = obj.data.dailyLogs || {}; colors = obj.data.calendarDayColors || {}; tags = obj.data.tags || []; customEmotions = obj.data.customEmotions || [];
      summary = 'Backup restored';
    } else {
      const m = _mergeData(cur, obj.data);
      accounts = m.accounts; dailyLogs = m.dailyLogs; colors = m.calendarDayColors; tags = m.tags; customEmotions = m.customEmotions || [];
      summary = `Merged: ${m.addedTrades} trades and ${m.addedLogs} journal days added`;
    }
    if (!accounts.length) accounts = [{ id: 'default', name: 'Primary Strategy', color: '#4f8cff', trades: [] }];
    const next = {
      tp_accounts: JSON.stringify(accounts),
      tp_daily_logs: JSON.stringify(dailyLogs),
      tp_calendar_day_colors: JSON.stringify(colors),
      tp_all_tags: JSON.stringify([...new Set(tags)]),
      tp_custom_emotions: JSON.stringify(customEmotions)
    };
    if (mode === 'replace' && obj.data.currentAccountId && accounts.some(a => a.id === obj.data.currentAccountId)) next.tp_current_strategy_id = obj.data.currentAccountId;
    if (mode === 'replace') Object.entries(obj.settings || {}).forEach(([k, v]) => { if (Persist.SETTING_KEYS.includes(k) && typeof v === 'string') next[k] = v; });

    const old = {};
    Object.keys(next).forEach(k => { old[k] = Persist.get(k); });
    const ok = await Persist.setManyAsync(next);
    if (!ok) {
      await Persist.setManyAsync(old);
      showToast('❌ Not enough browser storage to import this file — nothing was changed');
      btns.forEach(b => b.disabled = false);
      return;
    }
    if (mode === 'replace') {
      // Remove stale keys absent in the backup and prune unreferenced old images
      for (const k of [...Persist.DATA_KEYS, ...Persist.SETTING_KEYS]) {
        if (!Object.prototype.hasOwnProperty.call(next, k)) { try { await Persist.remove(k); } catch (e) {} }
      }
      if (obj.includesImages !== false) {
        const keep = new Set(importedKeys);
        accounts.forEach(ac => (ac.trades || []).forEach(t => collectImageKeys(t.charts).forEach(k => keep.add(k))));
        Object.values(dailyLogs).forEach(l => collectImageKeys(l.timeframeData).forEach(k => keep.add(k)));
        for (const k of await ImgStore.allKeys()) {
          const sk = String(k);
          if (sk !== BANNER_KEY && !keep.has(sk)) { try { await ImgStore.del(sk); } catch (e) {} }
        }
      }
    }
    await Persist.flush();
    sessionStorage.setItem('tp_import_done', summary);
    location.reload();
  } catch (e) {
    console.error(e);
    showToast('❌ Import failed: ' + (e.message || e) + ' — your data was not changed');
    btns.forEach(b => b.disabled = false);
  }
}

// ── settings card ──────────────────────────────────────────
function _ago(ts) {
  const s = Math.max(0, (Date.now() - ts) / 1000);
  if (s < 90) return 'just now';
  if (s < 3600) return Math.round(s / 60) + ' min ago';
  if (s < 86400) return Math.round(s / 3600) + ' h ago';
  return Math.round(s / 86400) + ' days ago';
}

async function renderBackupCard() {
  const last = parseInt(localStorage.getItem(LAST_BACKUP_KEY) || '0', 10);
  const el = document.getElementById('backup-last');
  if (el) {
    if (last) {
      el.textContent = 'Last export: ' + _ago(last);
      el.title = 'Last downloaded ' + new Date(last).toLocaleString();
      el.className = 'backup-last';
      el.style.display = '';
    } else {
      el.style.display = 'none';
    }
  }
  const undoWrap = document.getElementById('backup-undo-wrap');
  if (undoWrap) {
    try {
      const snaps = await Persist.listSnapshots();
      const prev = snaps.find(s => s.id === 'prev');
      if (prev) {
        const label = 'Before ' + String(prev.reason || 'last action').replace(/^before\s*/i, '');
        const plural = (n, s, p) => n + ' ' + (n === 1 ? s : (p || s + 's'));
        const counts = `${plural(prev.counts.strategies || 1, 'strategy', 'strategies')} · ${plural(prev.counts.trades, 'trade')} · ${plural(prev.counts.logs, 'journal day')}`;
        undoWrap.innerHTML =
          `<div class="backup-undo-bar">` +
            `<div class="backup-undo-info">` +
              `<b>Quick Undo · ${esc(label)}</b>` +
              `<span>${esc(_ago(prev.savedAt))} · ${counts}</span>` +
            `</div>` +
            `<div class="snap-actions">` +
              `<button type="button" class="btn btn-ghost btn-sm" onclick="restoreSafetyCopy('prev')">Restore</button>` +
              `<button type="button" class="btn btn-ghost btn-sm" onclick="deleteSafetyCopy('prev')" aria-label="Dismiss quick undo">Dismiss</button>` +
            `</div>` +
          `</div>`;
        undoWrap.style.display = '';
      } else {
        undoWrap.innerHTML = '';
        undoWrap.style.display = 'none';
      }
    } catch (e) {
      undoWrap.innerHTML = '';
      undoWrap.style.display = 'none';
    }
  }
  if (typeof StrategyExport !== 'undefined' && StrategyExport.populateSelector) StrategyExport.populateSelector();
  Persist.refreshMeter();
}

async function restoreSafetyCopy(id) {
  const ok = await showConfirm({ icon: '⏪', title: 'Restore safety copy?', message: 'Your current data is saved first, then replaced by this copy. The page will reload.', okLabel: 'Restore', okDanger: false });
  if (!ok) return;
  try { await Persist.restoreSnapshot(id); } catch (e) { showToast('❌ ' + (e.message || e)); }
}

async function deleteSafetyCopy(id) {
  try { await ImgStore.backupDel(id); } catch (e) { showToast('❌ ' + (e.message || e)); }
  renderBackupCard();
}

async function deleteAllSafetyCopies() {
  const ok = await showConfirm({ icon: '🗑️', title: 'Clear safety copies?', message: 'Clears browser safety copies only. Your trades, journal, and downloaded files are untouched.', okLabel: 'Clear', okDanger: true });
  if (!ok) return;
  try { await ImgStore.backupClear(); showToast('🗑️ Safety copies cleared'); } catch (e) { showToast('❌ ' + (e.message || e)); }
  renderBackupCard();
}

// ── start-up hooks ─────────────────────────────────────────
function backupReminder() {
  const c = Persist.summarize(Persist.collect());
  if (!c.trades && !c.logs) return;
  // Skip nagging if user has connected/synced a Local Folder or Google Drive recently
  const hasFolder = (typeof LocalFolderSync !== 'undefined' && LocalFolderSync.isConnected && LocalFolderSync.isConnected()) ||
    parseInt(localStorage.getItem('tp_local_folder_last_save') || '0', 10) > 0;
  const hasDrive = parseInt(localStorage.getItem('tp_gdrive_last_sync') || '0', 10) > 0;
  if (hasFolder || hasDrive) return;
  const last = parseInt(localStorage.getItem(LAST_BACKUP_KEY) || '0', 10);
  if (last && Date.now() - last < BACKUP_REMINDER_DAYS * 864e5) return;
  const item = Persist.showBanner(last ? 'It has been over a week since your last backup file.' : 'Connect a Local Folder or download a backup in Settings to keep a copy on your device.', 'info');
  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'alert-action'; btn.textContent = 'Open Settings';
  btn.onclick = () => { item.remove(); showPage('settings'); };
  item.insertBefore(btn, item.lastChild);
}

(function startup() {
  const done = sessionStorage.getItem('tp_import_done');
  if (done) { sessionStorage.removeItem('tp_import_done'); setTimeout(() => showToast('✅ ' + done), 400); }
  const rec = sessionStorage.getItem('tp_recovered');
  if (rec) { sessionStorage.removeItem('tp_recovered'); setTimeout(() => Persist.showBanner('Your saved data could not be read, so it was restored from the latest automatic safety copy.', 'warn'), 600); }
  (async function hydrateStorage() {
    await Persist.init();
    await Persist.recoverIfNeeded();
    await Persist.requestPersistent();
    if (typeof GoogleDriveSync !== 'undefined' && GoogleDriveSync.init) GoogleDriveSync.init();
    if (typeof LocalFolderSync !== 'undefined' && LocalFolderSync.init) await LocalFolderSync.init();
    if (typeof currentPage !== 'undefined' && currentPage === 'settings') renderBackupCard();
    else Persist.refreshMeter();
    setTimeout(backupReminder, 4000);
    setTimeout(() => Persist.snapshot('auto'), 6000);
  })();
})();
