// ============================================================
// LOCAL FOLDER SYNC — File System Access API (Zero Browser Quota Limit)
//
// Saves your journal and chart screenshots directly into a real folder
// on your computer's hard drive (Chrome, Edge, Brave, Opera desktop):
//   <chosen-folder>/
//     ├── journal-data.json   (strategies, trades, logs, tags, checklists, emotions, settings)
//     └── images/             (individual chart screenshots, synced incrementally)
//
// Because files live on your hard drive instead of inside browser quota:
//   • No 2 GB / 5 MB browser limit — limited only by your hard drive space
//   • Optional Auto-Save writes every edit directly to your folder
//   • ImgStore falls back to reading images directly from your folder even if
//     browser cache is cleared or full
// ============================================================

const LocalFolderSync = (() => {
  const HANDLE_KEY = 'local_folder_dir';
  const DATA_FILE = 'journal-data.json';
  const IMAGES_DIR = 'images';
  const AUTOSAVE_KEY = 'tp_local_folder_autosave';
  const LAST_SAVE_KEY = 'tp_local_folder_last_save';

  let _dirHandle = null;      // FileSystemDirectoryHandle (saved or active)
  let _hasPermission = false; // true once readwrite permission is granted
  let _manifest = {};         // { [imgKey]: filename }
  let _folderMeta = null;     // { hasDataFile, dataSize, modifiedAt, imageCount }
  let _pendingLoad = null;    // { payload, imagesDirHandle, missingKeys, totalRemoteImages }
  let _autoSaveTimer = null;
  let _busy = false;
  let _lastError = '';

  // ── Pure helpers (unit-tested in Node) ─────────────────────────────────────
  function sanitizeImageFilename(key, mimeType) {
    const base = String(key == null ? '' : key)
      .replace(/[^A-Za-z0-9._-]/g, '_')
      .replace(/^\.+/, '')
      .slice(0, 180) || 'image';
    const extMap = {
      'image/webp': '.webp',
      'image/jpeg': '.jpg',
      'image/jpg': '.jpg',
      'image/png': '.png',
      'image/gif': '.gif',
      'image/svg+xml': '.svg'
    };
    const ext = extMap[String(mimeType || '').toLowerCase()] || '';
    if (ext && !base.toLowerCase().endsWith(ext)) return base + ext;
    return base;
  }

  function stripImageExtension(filename) {
    return String(filename || '').replace(/\.(webp|png|jpe?g|gif|svg)$/i, '');
  }

  function buildFolderPayload(localData, imageManifest) {
    const d = localData || {};
    const settings = d.settings || {};
    const data = {
      accounts: Array.isArray(d.accounts) ? d.accounts : [],
      dailyLogs: (d.dailyLogs && typeof d.dailyLogs === 'object' && !Array.isArray(d.dailyLogs)) ? d.dailyLogs : {},
      calendarDayColors: (d.calendarDayColors && typeof d.calendarDayColors === 'object') ? d.calendarDayColors : {},
      tags: Array.isArray(d.tags) ? d.tags : [],
      customEmotions: Array.isArray(d.customEmotions) ? d.customEmotions : [],
      currentAccountId: d.currentAccountId || null
    };
    let trades = 0;
    data.accounts.forEach(a => { trades += (a.trades || []).length; });
    return {
      app: 'bodys-trades',
      formatVersion: 1,
      savedAt: new Date().toISOString(),
      counts: {
        strategies: data.accounts.length,
        trades,
        journalDays: Object.keys(data.dailyLogs).length,
        tags: data.tags.length
      },
      imageManifest: Object.assign({}, imageManifest || {}),
      data,
      settings
    };
  }

  function validateFolderPayload(obj) {
    if (!obj || typeof obj !== 'object') return { ok: false, error: 'Invalid JSON file' };
    if (obj.app !== 'bodys-trades') return { ok: false, error: 'Not a Body\'s Trades folder file' };
    if (obj.formatVersion && obj.formatVersion > 1) return { ok: false, error: 'Folder data was saved by a newer version of the app' };
    if (!obj.data || !Array.isArray(obj.data.accounts)) return { ok: false, error: 'Folder file is missing strategy data' };
    return { ok: true };
  }

  function diffFolderImages(localKeys, folderFilenames, manifest) {
    const fileSet = new Set((folderFilenames || []).map(String));
    const baseToFile = new Map();
    fileSet.forEach(fn => {
      baseToFile.set(fn, fn);
      const stripped = stripImageExtension(fn);
      if (stripped && !baseToFile.has(stripped)) baseToFile.set(stripped, fn);
    });
    const m = manifest || {};
    const toWrite = [];
    const present = new Map();
    (localKeys || []).forEach(k => {
      const key = String(k);
      const mapped = m[key];
      if (mapped && fileSet.has(mapped)) {
        present.set(key, mapped);
      } else if (baseToFile.has(key)) {
        present.set(key, baseToFile.get(key));
      } else {
        const safe = sanitizeImageFilename(key);
        if (baseToFile.has(safe)) present.set(key, baseToFile.get(safe));
        else toWrite.push(key);
      }
    });
    return { toWrite, present };
  }

  // ── Environment capability checks ──────────────────────────────────────────
  function isSupported() {
    return typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function';
  }

  function isInCrossOriginFrame() {
    try {
      return window.self !== window.top && !window.top.location.href;
    } catch (e) {
      return true;
    }
  }

  function isAutoSaveEnabled() {
    try { return localStorage.getItem(AUTOSAVE_KEY) !== '0'; } catch (e) { return true; }
  }

  function setAutoSaveEnabled(enabled) {
    try { localStorage.setItem(AUTOSAVE_KEY, enabled ? '1' : '0'); } catch (e) {}
    renderCard();
    if (enabled && isConnected()) scheduleAutoSave();
  }

  function isConnected() {
    return !!(_dirHandle && _hasPermission);
  }

  function getFolderName() {
    return _dirHandle ? (_dirHandle.name || '') : '';
  }

  // ── Helpers for FileSystemDirectoryHandle I/O ──────────────────────────────
  async function _checkPermission(handle, requestIfNeeded) {
    if (!handle) return false;
    try {
      const opts = { mode: 'readwrite' };
      if (typeof handle.queryPermission === 'function') {
        if ((await handle.queryPermission(opts)) === 'granted') return true;
      }
      if (requestIfNeeded && typeof handle.requestPermission === 'function') {
        if ((await handle.requestPermission(opts)) === 'granted') return true;
      }
      return false;
    } catch (e) {
      return false;
    }
  }

  async function _listImagesDir(dirHandle, createIfMissing) {
    try {
      const imgDir = await dirHandle.getDirectoryHandle(IMAGES_DIR, { create: !!createIfMissing });
      const names = [];
      if (typeof imgDir.entries === 'function') {
        for await (const [name, entry] of imgDir.entries()) {
          if (entry && entry.kind === 'file') names.push(name);
        }
      } else if (typeof imgDir.values === 'function') {
        for await (const entry of imgDir.values()) {
          if (entry && entry.kind === 'file') names.push(entry.name);
        }
      }
      return { imgDir, names };
    } catch (e) {
      if (!createIfMissing) return { imgDir: null, names: [] };
      throw e;
    }
  }

  async function _writeTextFile(dirHandle, filename, text) {
    const fileHandle = await dirHandle.getFileHandle(filename, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(text);
    await writable.close();
  }

  async function _writeBlobFile(dirHandle, filename, blob) {
    const fileHandle = await dirHandle.getFileHandle(filename, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(blob);
    await writable.close();
  }

  async function _readFileObj(dirHandle, filename) {
    try {
      const fh = await dirHandle.getFileHandle(filename, { create: false });
      return await fh.getFile();
    } catch (e) {
      return null;
    }
  }

  function _collectLocalImageKeys(acList, logsMap) {
    const keys = new Set();
    (acList || []).forEach(ac => {
      (ac.trades || []).forEach(t => {
        if (typeof collectImageKeys === 'function') collectImageKeys(t.charts).forEach(k => keys.add(k));
      });
    });
    Object.values(logsMap || {}).forEach(l => {
      if (typeof collectImageKeys === 'function') collectImageKeys(l.timeframeData).forEach(k => keys.add(k));
    });
    return [...keys];
  }

  function _clearLog() {
    const el = document.getElementById('localfolder-log');
    if (el) el.innerHTML = '';
  }

  function _addLog(msg) {
    const el = document.getElementById('localfolder-log');
    if (!el) return;
    const line = document.createElement('div');
    line.textContent = msg;
    el.appendChild(line);
  }

  function _setBusy(busy, label) {
    _busy = busy;
    const ids = ['btn-lf-choose', 'btn-lf-reconnect', 'btn-lf-save', 'btn-lf-load', 'btn-lf-change', 'btn-lf-disconnect', 'btn-lf-free-cache'];
    ids.forEach(id => {
      const b = document.getElementById(id);
      if (b) b.disabled = busy;
    });
    const st = document.getElementById('localfolder-live-state');
    if (st) {
      st.textContent = busy ? (label || 'Working…') : '';
      st.style.display = busy ? '' : 'none';
    }
  }

  // ── Inspect connected folder contents ──────────────────────────────────────
  async function _inspectFolder() {
    if (!isConnected()) return null;
    try {
      const dataFile = await _readFileObj(_dirHandle, DATA_FILE);
      const { names } = await _listImagesDir(_dirHandle, false);
      if (dataFile) {
        try {
          const parsed = JSON.parse(await dataFile.text());
          if (parsed && parsed.imageManifest && typeof parsed.imageManifest === 'object') {
            _manifest = Object.assign({}, parsed.imageManifest, _manifest);
          }
        } catch (_) {}
      }
      _folderMeta = {
        hasDataFile: !!dataFile,
        dataSize: dataFile ? dataFile.size : 0,
        modifiedAt: dataFile ? dataFile.lastModified : 0,
        imageCount: names.length,
        imageNames: names
      };
      return _folderMeta;
    } catch (e) {
      console.warn('Folder inspection failed:', e);
      return null;
    }
  }

  // ── Connect / Reconnect / Disconnect ───────────────────────────────────────
  async function chooseFolder() {
    if (_busy) return;
    _lastError = '';
    if (!isSupported()) {
      _lastError = 'Your browser does not support direct local folder access. Open this app in Chrome, Edge, or Brave on desktop.';
      renderCard();
      showToast('⚠️ Local folder access requires desktop Chrome, Edge, or Brave');
      return;
    }
    try {
      const handle = await window.showDirectoryPicker({ id: 'bodys-trades-folder', mode: 'readwrite' });
      const granted = await _checkPermission(handle, true);
      if (!granted) {
        showToast('Folder permission was not granted');
        return;
      }
      _dirHandle = handle;
      _hasPermission = true;
      _manifest = {};
      try { await ImgStore.handlePut(HANDLE_KEY, handle); } catch (e) { console.warn('Could not persist folder handle:', e); }
      await _inspectFolder();
      renderCard();
      if (window.Persist) Persist.refreshMeter();
      if (isAutoSaveEnabled() && _folderMeta && !_folderMeta.hasDataFile) {
        await saveNow({ silent: false });
      } else {
        showToast(`✅ Connected local folder "${handle.name}"`);
      }
    } catch (e) {
      if (e && e.name === 'AbortError') return; // user cancelled picker
      console.error('chooseFolder failed:', e);
      if (e && (e.name === 'SecurityError' || /cross origin|sub frame|iframe/i.test(String(e.message || '')))) {
        _lastError = 'Direct folder access is blocked inside an embedded preview frame. Open this app URL directly in its own Chrome or Edge browser tab to connect a local folder.';
      } else {
        _lastError = 'Could not open folder: ' + (e.message || e);
      }
      renderCard();
      showToast('❌ ' + _lastError);
    }
  }

  async function reconnectFolder() {
    if (_busy || !_dirHandle) return;
    _lastError = '';
    try {
      const granted = await _checkPermission(_dirHandle, true);
      if (!granted) {
        showToast('Write permission is needed to sync with your folder');
        return;
      }
      _hasPermission = true;
      await _inspectFolder();
      renderCard();
      if (window.Persist) Persist.refreshMeter();
      showToast(`✅ Reconnected "${_dirHandle.name}"`);
    } catch (e) {
      console.error('reconnectFolder failed:', e);
      _lastError = 'Could not reconnect folder: ' + (e.message || e);
      renderCard();
      showToast('❌ ' + _lastError);
    }
  }

  async function disconnectFolder() {
    if (_busy) return;
    clearTimeout(_autoSaveTimer);
    _dirHandle = null;
    _hasPermission = false;
    _folderMeta = null;
    _manifest = {};
    _pendingLoad = null;
    _lastError = '';
    try { await ImgStore.handleDel(HANDLE_KEY); } catch (_) {}
    _clearLog();
    renderCard();
    if (window.Persist) Persist.refreshMeter();
    showToast('Disconnected local folder (files on your computer were not deleted)');
  }

  // ── Direct single-image write & fallback read (enables zero browser limit!) ─
  async function writeSingleImage(key, dataUrl) {
    if (!isConnected() || !key || !dataUrl) return false;
    try {
      const m = /^data:([^;,]+)/.exec(dataUrl || '');
      const mimeType = m ? m[1] : 'image/png';
      const blob = await fetch(dataUrl).then(r => r.blob());
      const { imgDir } = await _listImagesDir(_dirHandle, true);
      const filename = _manifest[key] || sanitizeImageFilename(key, mimeType);
      await _writeBlobFile(imgDir, filename, blob);
      _manifest[key] = filename;
      return true;
    } catch (e) {
      console.warn('LocalFolderSync.writeSingleImage failed:', key, e);
      return false;
    }
  }

  async function readImageBlob(key) {
    if (!isConnected() || !key) return null;
    try {
      const { imgDir, names } = await _listImagesDir(_dirHandle, false);
      if (!imgDir) return null;
      const mapped = _manifest[key];
      const candidates = [];
      if (mapped) candidates.push(mapped);
      const safeBase = sanitizeImageFilename(key);
      for (const n of names) {
        if (n === key || stripImageExtension(n) === key || stripImageExtension(n) === safeBase) {
          if (!candidates.includes(n)) candidates.push(n);
        }
      }
      for (const fn of candidates) {
        const f = await _readFileObj(imgDir, fn);
        if (f) {
          _manifest[key] = fn;
          return f;
        }
      }
      return null;
    } catch (e) {
      return null;
    }
  }

  // ── Save all data + new chart screenshots to connected folder ──────────────
  async function saveNow(opts) {
    const silent = !!(opts && opts.silent);
    if (!isConnected()) {
      if (!silent) showToast('Connect a local folder first');
      return false;
    }
    if (_busy) return false;
    if (!silent) { _clearLog(); _setBusy(true, 'Saving to local folder…'); }

    try {
      const localData = (typeof _parseLocal === 'function')
        ? _parseLocal()
        : { accounts, dailyLogs, calendarDayColors, tags: getAllTags(), customEmotions: getCustomEmotions(), currentAccountId, settings: {} };
      const localKeys = _collectLocalImageKeys(localData.accounts, localData.dailyLogs);
      const { imgDir, names } = await _listImagesDir(_dirHandle, localKeys.length > 0);
      const { toWrite, present } = diffFolderImages(localKeys, names, _manifest);

      present.forEach((fn, k) => { _manifest[k] = fn; });

      let writtenImgs = 0;
      let skippedImgs = present.size;
      let failedImgs = 0;

      if (toWrite.length > 0 && imgDir) {
        if (!silent) _addLog(`Saving ${toWrite.length} new chart screenshot(s) to ${IMAGES_DIR}/…`);
        for (const key of toWrite) {
          try {
            const dataUrl = await ImgStore.getDataUrl(key);
            if (!dataUrl) { failedImgs++; continue; }
            const m = /^data:([^;,]+)/.exec(dataUrl || '');
            const mimeType = m ? m[1] : 'image/png';
            const blob = await fetch(dataUrl).then(r => r.blob());
            const fn = sanitizeImageFilename(key, mimeType);
            await _writeBlobFile(imgDir, fn, blob);
            _manifest[key] = fn;
            writtenImgs++;
          } catch (imgErr) {
            console.warn('Failed to write image to local folder:', key, imgErr);
            failedImgs++;
          }
        }
      }

      const payload = buildFolderPayload(localData, _manifest);
      const jsonText = JSON.stringify(payload, null, 2);
      await _writeTextFile(_dirHandle, DATA_FILE, jsonText);

      try { localStorage.setItem(LAST_SAVE_KEY, String(Date.now())); } catch (_) {}
      await _inspectFolder();

      if (!silent) {
        _addLog(`Saved ${DATA_FILE} (${formatBytes(jsonText.length)} · ${payload.counts.trades} trades, ${payload.counts.journalDays} journal days)`);
        _addLog(`Chart screenshots: ${writtenImgs} saved, ${skippedImgs} already in folder${failedImgs ? `, ${failedImgs} skipped` : ''}`);
        showToast(failedImgs
          ? `⚠️ Saved to "${_dirHandle.name}" (${failedImgs} images could not be read)`
          : `✅ Saved to folder "${_dirHandle.name}"`);
      }
      renderCard();
      return true;
    } catch (e) {
      console.error('LocalFolderSync.saveNow failed:', e);
      if (!silent) {
        _addLog('Error: ' + (e.message || e));
        showToast('❌ Could not save to local folder: ' + (e.message || e));
      }
      return false;
    } finally {
      if (!silent) _setBusy(false);
    }
  }

  function scheduleAutoSave() {
    if (!isConnected() || !isAutoSaveEnabled()) return;
    clearTimeout(_autoSaveTimer);
    _autoSaveTimer = setTimeout(() => {
      saveNow({ silent: true });
    }, 1200);
  }

  // ── Load / Restore from connected folder (uses Import Preview modal) ───────
  async function loadFromFolder() {
    if (_busy) return;
    if (!isConnected()) { showToast('Connect a local folder first'); return; }
    _clearLog();
    _setBusy(true, 'Reading local folder…');

    try {
      const dataFile = await _readFileObj(_dirHandle, DATA_FILE);
      if (!dataFile) {
        _addLog(`No "${DATA_FILE}" found inside "${_dirHandle.name}" yet.`);
        showToast(`No "${DATA_FILE}" found in this folder yet — click Save to Folder Now first.`);
        return;
      }
      const parsed = JSON.parse(await dataFile.text());
      const valid = validateFolderPayload(parsed);
      if (!valid.ok) throw new Error(valid.error);

      const manifest = (parsed.imageManifest && typeof parsed.imageManifest === 'object') ? parsed.imageManifest : {};
      const { imgDir, names } = await _listImagesDir(_dirHandle, false);
      const refKeys = _collectLocalImageKeys(parsed.data.accounts, parsed.data.dailyLogs);
      const { present } = diffFolderImages(refKeys, names, manifest);

      const missingLocal = [];
      for (const [k, fn] of present.entries()) {
        if (!(await ImgStore.has(k))) missingLocal.push({ key: k, filename: fn });
      }

      _pendingLoad = {
        payload: parsed,
        imgDir,
        presentMap: present,
        missingLocal
      };

      const c = parsed.counts || { strategies: parsed.data.accounts.length, trades: 0, journalDays: Object.keys(parsed.data.dailyLogs || {}).length };
      const savedAtStr = parsed.savedAt ? new Date(parsed.savedAt).toLocaleString() : new Date(dataFile.lastModified).toLocaleString();

      const summaryEl = document.getElementById('import-summary');
      const modalEl = document.getElementById('import-modal');
      if (summaryEl && modalEl) {
        summaryEl.innerHTML =
          `<div class="import-file">Local Folder · ${esc(_dirHandle.name)}/${esc(DATA_FILE)}</div>` +
          `<div class="import-grid">` +
          `<div><b>${c.strategies}</b><span>strategies</span></div>` +
          `<div><b>${c.trades}</b><span>trades</span></div>` +
          `<div><b>${c.journalDays}</b><span>journal days</span></div>` +
          `<div><b>${present.size}</b><span>images (${missingLocal.length} new)</span></div></div>` +
          `<div class="import-date">Saved ${esc(savedAtStr)}</div>`;
        modalEl.dataset.source = 'localfolder';
        modalEl.classList.add('open');
      }
    } catch (e) {
      console.error('loadFromFolder failed:', e);
      _addLog('Error: ' + (e.message || e));
      showToast('❌ Could not read folder: ' + (e.message || e));
    } finally {
      _setBusy(false);
    }
  }

  async function applyPendingLoad(mode) {
    const pending = _pendingLoad;
    if (!pending) return false;
    const btns = document.querySelectorAll('#import-modal button');
    btns.forEach(b => { b.disabled = true; });
    _setBusy(true, 'Loading from local folder…');

    try {
      await Persist.snapshot('before folder load');

      // Load missing images into browser cache best-effort (even if browser quota fills up,
      // ImgStore.get() still reads them directly from the connected local folder!)
      let imgLoaded = 0;
      if (pending.imgDir && pending.missingLocal.length) {
        for (const item of pending.missingLocal) {
          try {
            const f = await _readFileObj(pending.imgDir, item.filename);
            if (!f) continue;
            const dataUrl = await new Promise((res, rej) => {
              const r = new FileReader();
              r.onload = () => res(r.result);
              r.onerror = () => rej(r.error);
              r.readAsDataURL(f);
            });
            await ImgStore.put(item.key, dataUrl);
            imgLoaded++;
          } catch (e) {
            if (typeof _isQuotaError === 'function' && _isQuotaError(e)) break;
          }
        }
      }

      const cur = (typeof _parseLocal === 'function')
        ? _parseLocal()
        : { accounts, dailyLogs, calendarDayColors, tags: getAllTags(), customEmotions: getCustomEmotions(), currentAccountId, settings: {} };
      const inc = pending.payload.data;
      let nextAccounts, nextLogs, nextColors, nextTags, nextEmotions, summary;

      if (mode === 'replace') {
        nextAccounts = inc.accounts || [];
        nextLogs = inc.dailyLogs || {};
        nextColors = inc.calendarDayColors || {};
        nextTags = inc.tags || [];
        nextEmotions = inc.customEmotions || [];
        summary = `Loaded from folder "${_dirHandle.name}"${imgLoaded ? ` (+${imgLoaded} images)` : ''}`;
      } else {
        const m = _mergeData(cur, inc);
        nextAccounts = m.accounts;
        nextLogs = m.dailyLogs;
        nextColors = m.calendarDayColors;
        nextTags = m.tags;
        nextEmotions = m.customEmotions || [];
        summary = `Merged from folder: ${m.addedTrades} trades, ${m.addedLogs} journal days added`;
      }

      if (!nextAccounts.length) nextAccounts = [{ id: 'default', name: 'Primary Strategy', color: '#4f8cff', trades: [] }];
      const nextMap = {
        tp_accounts: JSON.stringify(nextAccounts),
        tp_daily_logs: JSON.stringify(nextLogs),
        tp_calendar_day_colors: JSON.stringify(nextColors),
        tp_all_tags: JSON.stringify([...new Set(nextTags)]),
        tp_custom_emotions: JSON.stringify(nextEmotions)
      };
      if (mode === 'replace' && inc.currentAccountId && nextAccounts.some(a => a.id === inc.currentAccountId)) {
        nextMap.tp_current_strategy_id = inc.currentAccountId;
      }
      if (mode === 'replace' && pending.payload.settings) {
        Object.entries(pending.payload.settings).forEach(([k, v]) => {
          if (Persist.SETTING_KEYS.includes(k) && typeof v === 'string') nextMap[k] = v;
        });
      }

      const ok = await Persist.setManyAsync(nextMap);
      if (!ok) throw new Error('Could not save loaded data');
      if (mode === 'replace') {
        for (const k of [...Persist.DATA_KEYS, ...Persist.SETTING_KEYS]) {
          if (!Object.prototype.hasOwnProperty.call(nextMap, k)) {
            try { await Persist.remove(k); } catch (_) {}
          }
        }
      }

      await Persist.flush();
      _pendingLoad = null;
      sessionStorage.setItem('tp_import_done', summary);
      location.reload();
      return true;
    } catch (e) {
      console.error('applyPendingLoad failed:', e);
      showToast('❌ Could not load folder data: ' + (e.message || e));
      btns.forEach(b => { b.disabled = false; });
      _setBusy(false);
      return false;
    }
  }

  function clearPendingLoad() {
    _pendingLoad = null;
  }

  // ── Free browser image cache (keeps images on hard drive folder only!) ─────
  async function freeBrowserImageCache() {
    if (_busy) return;
    if (!isConnected()) { showToast('Connect a local folder first'); return; }
    const ok = await showConfirm({
      icon: 'alert',
      title: 'Free browser image cache?',
      message: `First saves all chart screenshots to "${_dirHandle.name}/${IMAGES_DIR}/", then clears the browser's duplicate image cache to free up browser storage. Your screenshots stay safely in your local folder and continue loading directly from your hard drive.`,
      okLabel: 'Sync & Free Browser Space',
      okDanger: false
    });
    if (!ok) return;

    const saved = await saveNow({ silent: false });
    if (!saved) return;

    _setBusy(true, 'Clearing browser image cache…');
    try {
      // Only remove cached images confirmed to exist inside <folder>/images/
      const { names } = await _listImagesDir(_dirHandle, false);
      const { present } = diffFolderImages(await ImgStore.allKeys(), names, _manifest);
      let removed = 0;
      for (const sk of present.keys()) {
        if (typeof BANNER_KEY !== 'undefined' && sk === BANNER_KEY) continue;
        await ImgStore.del(sk);
        removed++;
      }
      _addLog(`Freed ${removed} cached image(s) from browser storage — now loading directly from "${_dirHandle.name}/${IMAGES_DIR}/".`);
      if (window.Persist) Persist.refreshMeter();
      showToast(removed
        ? `✅ Freed browser image cache (${removed} image${removed === 1 ? '' : 's'} now served from your local folder)`
        : 'Browser image cache is already empty');
    } catch (e) {
      showToast('❌ Could not clear browser cache: ' + (e.message || e));
    } finally {
      _setBusy(false);
    }
  }

  // ── Settings Card UI Renderer ──────────────────────────────────────────────
  function _ago(ts) {
    if (!ts) return '';
    const s = Math.max(0, (Date.now() - ts) / 1000);
    if (s < 90) return 'just now';
    if (s < 3600) return Math.round(s / 60) + ' min ago';
    if (s < 86400) return Math.round(s / 3600) + ' h ago';
    return Math.round(s / 86400) + ' days ago';
  }

  function renderCard() {
    const disBox = document.getElementById('localfolder-disconnected-box');
    const reconBox = document.getElementById('localfolder-reconnect-box');
    const conBox = document.getElementById('localfolder-connected-box');
    const pill = document.getElementById('localfolder-status-pill');
    const errEl = document.getElementById('localfolder-error');
    const supportNote = document.getElementById('localfolder-support-note');

    if (!disBox || !reconBox || !conBox) return;

    const connected = isConnected();
    const needsReconnect = !!(_dirHandle && !_hasPermission);
    disBox.style.display = (!connected && !needsReconnect) ? '' : 'none';
    reconBox.style.display = needsReconnect ? '' : 'none';
    conBox.style.display = connected ? '' : 'none';

    if (errEl) {
      errEl.textContent = _lastError || '';
      errEl.style.display = _lastError ? '' : 'none';
    }

    if (supportNote) {
      if (!isSupported()) {
        supportNote.textContent = 'Direct folder access requires Chrome, Edge, or Brave on desktop (not supported in Firefox/Safari yet).';
        supportNote.style.display = '';
      } else if (isInCrossOriginFrame()) {
        supportNote.textContent = 'Tip: If your browser blocks the folder picker inside an embedded preview, open this app directly in its own Chrome or Edge tab.';
        supportNote.style.display = '';
      } else {
        supportNote.style.display = 'none';
      }
    }

    const lastSave = parseInt(localStorage.getItem(LAST_SAVE_KEY) || '0', 10);

    if (pill) {
      if (connected) {
        pill.textContent = lastSave ? 'Saved ' + _ago(lastSave) : 'Folder connected';
        pill.className = 'backup-last';
      } else if (needsReconnect) {
        pill.textContent = 'Click Reconnect';
        pill.className = 'backup-last stale';
      } else {
        pill.textContent = 'Not connected';
        pill.className = 'backup-last stale';
      }
    }

    if (needsReconnect && _dirHandle) {
      const nameEl = document.getElementById('localfolder-reconnect-name');
      if (nameEl) nameEl.textContent = _dirHandle.name || 'Saved folder';
    }

    if (connected && _dirHandle) {
      const nameEl = document.getElementById('localfolder-name');
      const metaEl = document.getElementById('localfolder-meta');
      const autoEl = document.getElementById('localfolder-autosave-toggle');
      if (nameEl) nameEl.textContent = _dirHandle.name || 'Local folder';
      if (autoEl) autoEl.checked = isAutoSaveEnabled();
      if (metaEl) {
        if (_folderMeta && _folderMeta.hasDataFile) {
          const mod = _folderMeta.modifiedAt ? new Date(_folderMeta.modifiedAt).toLocaleString() : 'just now';
          metaEl.textContent = `Folder "${_dirHandle.name}" · ${DATA_FILE} (${formatBytes(_folderMeta.dataSize)}) · ${_folderMeta.imageCount} screenshot${_folderMeta.imageCount === 1 ? '' : 's'} in ${IMAGES_DIR}/ · Updated ${mod}`;
        } else {
          metaEl.textContent = `Folder "${_dirHandle.name}" is ready — click Save to Folder Now to write ${DATA_FILE} and your screenshots.`;
        }
      }
    }
  }

  async function init() {
    try {
      if (typeof ImgStore !== 'undefined' && typeof ImgStore.handleGet === 'function') {
        const saved = await ImgStore.handleGet(HANDLE_KEY);
        if (saved) {
          _dirHandle = saved;
          _hasPermission = await _checkPermission(saved, false);
          if (_hasPermission) await _inspectFolder();
        }
      }
    } catch (e) {
      console.warn('LocalFolderSync init warning:', e);
    }
    renderCard();
  }

  return {
    DATA_FILE,
    IMAGES_DIR,
    init,
    isSupported,
    isConnected,
    getFolderName,
    isAutoSaveEnabled,
    setAutoSaveEnabled,
    chooseFolder,
    reconnectFolder,
    disconnectFolder,
    saveNow,
    scheduleAutoSave,
    loadFromFolder,
    applyPendingLoad,
    clearPendingLoad,
    freeBrowserImageCache,
    writeSingleImage,
    readImageBlob,
    renderCard,
    sanitizeImageFilename,
    stripImageExtension,
    buildFolderPayload,
    validateFolderPayload,
    diffFolderImages
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    sanitizeImageFilename: LocalFolderSync.sanitizeImageFilename,
    stripImageExtension: LocalFolderSync.stripImageExtension,
    buildFolderPayload: LocalFolderSync.buildFolderPayload,
    validateFolderPayload: LocalFolderSync.validateFolderPayload,
    diffFolderImages: LocalFolderSync.diffFolderImages
  };
}
