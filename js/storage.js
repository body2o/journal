// ============================================================
// STORAGE SAFETY — IndexedDB-backed journal persistence,
// automatic localStorage migration, safety copies, crash recovery
//
// Primary Journal Data (DATA_KEYS) lives in IndexedDB ('kv' store)
// so it is NOT capped by the ~5 MB localStorage limit.
// Lightweight UI preferences (SETTING_KEYS) stay in localStorage
// so themes and layout paint synchronously on frame 0.
//
// Keeps at most 2 snapshots in IndexedDB:
//   auto : latest non-empty state (used to recover if storage is wiped/corrupt)
//   prev : last snapshot taken right before a risky action (pull, import, clear, restore)
// ============================================================
const Persist = (() => {
  const DATA_KEYS = ['tp_accounts', 'tp_daily_logs', 'tp_calendar_day_colors', 'tp_all_tags', 'tp_current_strategy_id', 'tp_custom_emotions'];
  const SETTING_KEYS = ['tp_theme', 'tp_theme_name', 'tp_fx_enabled', 'tp_fx_intensity', 'tp_effect_override', 'tp_be_threshold', 'tp_sidebar_collapsed', 'tp_bg'];
  const DATA_KEY_SET = new Set(DATA_KEYS);
  const _utf8 = (typeof TextEncoder !== 'undefined') ? new TextEncoder() : null;

  // In-memory mirror of DATA_KEYS so existing synchronous callers keep working
  // seamlessly while writes persist asynchronously to IndexedDB.
  const _cache = new Map();
  const _dirtyKeys = new Set();
  const _pendingWrites = new Set();
  let _hydrated = false;
  let _initPromise = null;
  let _idbAvailable = typeof indexedDB !== 'undefined' && typeof ImgStore !== 'undefined';
  let _timer = null;
  let _warnedFull = false;

  // Pre-seed cache from any legacy localStorage DATA_KEYS so frame 0 renders
  // immediately before async IndexedDB migration finishes.
  DATA_KEYS.forEach(k => {
    try {
      const v = localStorage.getItem(k);
      if (v != null) _cache.set(k, v);
    } catch (e) {}
  });

  // Cross-tab change detection (BroadcastChannel for IndexedDB + storage event fallback)
  const _tabId = (typeof newId === 'function') ? newId('tab') : String(Math.random());
  let _bc = null;
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      _bc = new BroadcastChannel('bt_data_sync');
      _bc.onmessage = ev => {
        if (ev.data && ev.data.tabId !== _tabId && !window.__reloadWarned) {
          window.__reloadWarned = true;
          showBanner('Your data changed in another tab. Reload this tab before editing, otherwise one of the tabs will overwrite the other.', 'warn');
        }
      };
    }
  } catch (e) {}

  function _notifyOtherTabs(key) {
    if (!_bc) return;
    try { _bc.postMessage({ tabId: _tabId, key }); } catch (e) {}
  }

  function _trackWrite(promise) {
    _pendingWrites.add(promise);
    const done = () => _pendingWrites.delete(promise);
    promise.then(done, done);
    return promise;
  }

  function _handleWriteError(key, e) {
    console.error('Storage write failed for', key, e);
    if (_isQuota(e) && !_warnedFull) {
      _warnedFull = true;
      showBanner('Browser storage is full — your latest change was NOT saved. Download a backup from Settings.', 'error');
    }
  }

  function get(key) {
    if (DATA_KEY_SET.has(key)) {
      return _cache.has(key) ? _cache.get(key) : null;
    }
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }

  // Write a key. For DATA_KEYS: updates in-memory cache synchronously and persists
  // to IndexedDB ('kv' store). For SETTING_KEYS / misc: writes to localStorage.
  function set(key, value) {
    const str = String(value);
    if (DATA_KEY_SET.has(key)) {
      _cache.set(key, str);
      _dirtyKeys.add(key);
      if (_idbAvailable) {
        _trackWrite(
          ImgStore.kvPut(key, str).catch(e => {
            _handleWriteError(key, e);
            if (!_isQuota(e)) {
              // Non-quota IDB failure (e.g. restricted private mode): best-effort fallback
              try { localStorage.setItem(key, str); } catch (_) {}
            }
          })
        );
        _notifyOtherTabs(key);
        return true;
      }
    }
    try {
      localStorage.setItem(key, str);
      return true;
    } catch (e) {
      _handleWriteError(key, e);
      return false;
    }
  }

  async function setAsync(key, value) {
    const str = String(value);
    if (DATA_KEY_SET.has(key)) {
      _cache.set(key, str);
      _dirtyKeys.add(key);
      if (_idbAvailable) {
        try {
          await _trackWrite(ImgStore.kvPut(key, str));
          _notifyOtherTabs(key);
          return true;
        } catch (e) {
          _handleWriteError(key, e);
          return false;
        }
      }
    }
    try {
      localStorage.setItem(key, str);
      return true;
    } catch (e) {
      _handleWriteError(key, e);
      return false;
    }
  }

  async function setManyAsync(map) {
    const idbEntries = [];
    const lsEntries = [];
    for (const [k, v] of Object.entries(map || {})) {
      if (DATA_KEY_SET.has(k) && _idbAvailable) {
        if (v == null) { _cache.delete(k); } else { _cache.set(k, String(v)); }
        _dirtyKeys.add(k);
        idbEntries.push([k, v == null ? null : String(v)]);
      } else {
        lsEntries.push([k, v == null ? null : String(v)]);
      }
    }
    if (idbEntries.length) {
      try {
        await _trackWrite(ImgStore.kvPutMany(idbEntries));
        _notifyOtherTabs('batch');
      } catch (e) {
        _handleWriteError('batch', e);
        return false;
      }
    }
    for (const [k, v] of lsEntries) {
      try {
        if (v == null) localStorage.removeItem(k);
        else localStorage.setItem(k, v);
      } catch (e) {
        _handleWriteError(k, e);
        return false;
      }
    }
    return true;
  }

  async function remove(key) {
    if (DATA_KEY_SET.has(key)) {
      _cache.delete(key);
      _dirtyKeys.add(key);
      try { localStorage.removeItem(key); } catch (e) {}
      if (_idbAvailable) {
        try { await _trackWrite(ImgStore.kvDel(key)); } catch (e) { console.warn('kvDel failed for', key, e); }
      }
      _notifyOtherTabs(key);
      return;
    }
    try { localStorage.removeItem(key); } catch (e) {}
  }

  async function clearData() {
    DATA_KEYS.forEach(k => {
      _cache.delete(k);
      _dirtyKeys.add(k);
      try { localStorage.removeItem(k); } catch (e) {}
    });
    if (_idbAvailable) {
      try { await _trackWrite(ImgStore.kvClear()); } catch (e) { console.warn('kvClear failed', e); }
    }
  }

  async function flush() {
    if (!_pendingWrites.size) return;
    await Promise.allSettled([..._pendingWrites]);
  }

  function setJson(key, obj) { return set(key, JSON.stringify(obj)); }

  // ── startup hydration & automatic localStorage → IndexedDB migration ──────
  function init() {
    if (_initPromise) return _initPromise;
    _initPromise = (async () => {
      if (!_idbAvailable) {
        _hydrated = true;
        window.__storageWasEmpty = (!_cache.has('tp_accounts') && !_cache.has('tp_daily_logs'));
        return { source: 'localStorage', migrated: false };
      }
      try {
        const kvAll = await ImgStore.kvGetAll();
        const kvKeys = DATA_KEYS.filter(k => Object.prototype.hasOwnProperty.call(kvAll, k) && kvAll[k] != null);

        if (kvKeys.length > 0) {
          // Primary data already lives in IndexedDB — hydrate cache without clobbering newer writes
          kvKeys.forEach(k => {
            if (!_dirtyKeys.has(k)) _cache.set(k, String(kvAll[k]));
          });
          // Clean up any legacy DATA_KEYS still sitting in localStorage to free its 5 MB space
          DATA_KEYS.forEach(k => { try { localStorage.removeItem(k); } catch (e) {} });
          window.__storageWasEmpty = false;
          _hydrated = true;
          if (typeof reloadDataFromStorage === 'function') reloadDataFromStorage();
          return { source: 'indexeddb', migrated: false };
        }

        // IndexedDB 'kv' is empty — check for legacy localStorage DATA_KEYS and migrate seamlessly
        const legacyEntries = [];
        DATA_KEYS.forEach(k => {
          try {
            const v = localStorage.getItem(k);
            if (v != null) legacyEntries.push([k, v]);
          } catch (e) {}
        });

        if (legacyEntries.length > 0) {
          await ImgStore.kvPutMany(legacyEntries);
          legacyEntries.forEach(([k, v]) => {
            if (!_dirtyKeys.has(k)) _cache.set(k, v);
            try { localStorage.removeItem(k); } catch (e) {}
          });
          window.__storageWasEmpty = false;
          _hydrated = true;
          if (typeof reloadDataFromStorage === 'function') reloadDataFromStorage();
          return { source: 'indexeddb', migrated: true };
        }

        // Both IndexedDB 'kv' and localStorage are genuinely empty
        window.__storageWasEmpty = !_dirtyKeys.has('tp_accounts') && !_dirtyKeys.has('tp_daily_logs');
        _hydrated = true;
        if (typeof reloadDataFromStorage === 'function') reloadDataFromStorage();
        return { source: 'empty', migrated: false };
      } catch (e) {
        console.warn('IndexedDB unavailable for journal data, falling back to localStorage:', e);
        _idbAvailable = false;
        _hydrated = true;
        window.__storageWasEmpty = (!_cache.has('tp_accounts') && !_cache.has('tp_daily_logs'));
        return { source: 'localStorage', migrated: false };
      }
    })();
    return _initPromise;
  }

  // ── usage meter & live browser quota ──────────────────────
  function _strBytes(str) {
    const s = String(str || '');
    return _utf8 ? _utf8.encode(s).byteLength : s.length * 2;
  }

  function cacheDataBytes() {
    let bytes = 0;
    _cache.forEach((v, k) => { bytes += _strBytes(k) + _strBytes(v); });
    return bytes;
  }

  async function estimate() {
    const out = {
      dataBytes: cacheDataBytes(),
      images: 0,
      imageCount: 0,
      browserUsage: null,
      browserQuota: null,
      persisted: false,
      engine: _idbAvailable ? 'IndexedDB' : 'localStorage'
    };
    if (_idbAvailable) {
      try {
        const kv = await ImgStore.kvTotalBytes();
        if (kv && typeof kv.bytes === 'number') out.dataBytes = Math.max(kv.bytes, out.dataBytes);
      } catch (e) {}
    }
    try { const r = await ImgStore.totalBytes(); out.images = r.bytes; out.imageCount = r.count; } catch (e) {}
    try {
      if (navigator.storage && navigator.storage.estimate) {
        const est = await navigator.storage.estimate();
        if (typeof est.usage === 'number') out.browserUsage = est.usage;
        if (typeof est.quota === 'number' && est.quota > 0) out.browserQuota = est.quota;
      }
    } catch (e) {}
    try {
      if (navigator.storage && navigator.storage.persisted) {
        out.persisted = !!(await navigator.storage.persisted());
      }
    } catch (e) {}
    return out;
  }

  async function requestPersistent() {
    try {
      if (navigator.storage && navigator.storage.persist) return await navigator.storage.persist();
    } catch (e) {}
    return false;
  }

  let _meterTimer = null;
  function refreshMeter() {
    clearTimeout(_meterTimer);
    _meterTimer = setTimeout(async () => {
      const el = document.getElementById('storage-meter');
      const e = await estimate();
      const folderConnected = typeof LocalFolderSync !== 'undefined' && LocalFolderSync.isConnected && LocalFolderSync.isConnected();
      const totalUsed = e.browserUsage != null ? Math.max(e.browserUsage, e.dataBytes + e.images) : (e.dataBytes + e.images);
      const quota = e.browserQuota;
      if (!folderConnected && quota && quota > 0 && totalUsed > quota * 0.85 && !_warnedFull) {
        _warnedFull = true;
        showBanner('Browser storage is ' + Math.round(totalUsed / quota * 100) + '% full. Connect a Local Folder or export a backup in Settings.', 'warn');
      }
      if (!el || !el.offsetParent) return;
      const summary = summarize(collect());
      const plural = (n, s, p) => n + ' ' + (n === 1 ? s : (p || s + 's'));
      const folderName = (folderConnected && LocalFolderSync.getFolderName) ? LocalFolderSync.getFolderName() : '';
      const modeBadge = folderConnected
        ? `<span class="storage-mode-pill connected">Disk folder · ${esc(folderName || 'Connected')}</span>`
        : `<span class="storage-mode-pill">Browser storage</span>`;

      el.innerHTML =
        `<div class="storage-strip">` +
          `<div class="storage-strip-counts">` +
            `<b>${plural(summary.strategies, 'strategy', 'strategies')}</b>` +
            `<span class="storage-sep">·</span>` +
            `<b>${plural(summary.trades, 'trade')}</b>` +
            `<span class="storage-sep">·</span>` +
            `<b>${plural(summary.logs, 'journal day')}</b>` +
          `</div>` +
          `<div class="storage-strip-meta">` +
            `<span>Browser cache: <b>${formatBytes(e.dataBytes)}</b> data · <b>${formatBytes(e.images)}</b> (${plural(e.imageCount, 'image')})</span>` +
            modeBadge +
          `</div>` +
        `</div>`;
    }, 120);
  }

  // ── snapshots (just 'auto' + 'prev') ───────────────────────
  function collect() {
    const data = {};
    DATA_KEYS.forEach(k => { try { const v = get(k); if (v != null) data[k] = v; } catch (e) {} });
    const settings = {};
    SETTING_KEYS.forEach(k => { try { const v = localStorage.getItem(k); if (v != null) settings[k] = v; } catch (e) {} });
    return { data, settings };
  }

  function summarize(snap) {
    let trades = 0, logs = 0, strategies = 0;
    try { const a = JSON.parse(snap.data.tp_accounts || '[]'); strategies = a.length; a.forEach(x => trades += (x.trades || []).length); } catch (e) {}
    try { logs = Object.keys(JSON.parse(snap.data.tp_daily_logs || '{}')).length; } catch (e) {}
    return { trades, logs, strategies };
  }

  async function snapshot(reason) {
    try {
      const snap = Object.assign({ savedAt: Date.now(), reason: reason || 'auto' }, collect());
      snap.counts = summarize(snap);
      const hasData = snap.counts.trades || snap.counts.logs;
      const isBefore = !!(reason && reason.startsWith('before'));
      if (isBefore) {
        await ImgStore.backupPut('prev', snap);
        return;
      }
      if (!hasData) return; // never overwrite a good auto copy with an empty state
      await ImgStore.backupPut('auto', snap);
    } catch (e) { console.warn('snapshot failed', e); }
  }

  // Called after every data save.
  function touch() {
    clearTimeout(_timer);
    _timer = setTimeout(() => snapshot('auto'), 4000);
    refreshMeter();
    if (typeof LocalFolderSync !== 'undefined' && LocalFolderSync.scheduleAutoSave) {
      LocalFolderSync.scheduleAutoSave();
    }
  }

  async function listSnapshots() {
    const out = [];
    for (const k of ['prev', 'auto']) {
      const s = await ImgStore.backupGet(k);
      if (s) out.push({ id: k, savedAt: s.savedAt, reason: s.reason, counts: s.counts || summarize(s) });
    }
    return out.sort((a, b) => b.savedAt - a.savedAt);
  }

  async function restoreSnapshot(id) {
    const s = await ImgStore.backupGet(id);
    if (!s) throw new Error('Safety copy not found');
    await snapshot('before restore');
    const nextMap = {};
    DATA_KEYS.forEach(k => {
      if (s.data && Object.prototype.hasOwnProperty.call(s.data, k)) nextMap[k] = s.data[k];
      else nextMap[k] = null;
    });
    SETTING_KEYS.forEach(k => {
      if (s.settings && Object.prototype.hasOwnProperty.call(s.settings, k)) nextMap[k] = s.settings[k];
      else nextMap[k] = null;
    });
    const ok = await setManyAsync(nextMap);
    if (!ok) throw new Error('Could not write restored data to browser storage');
    await flush();
    location.reload();
  }

  // At startup (after init()): bring data back if storage lost it or it was corrupt.
  async function recoverIfNeeded() {
    try {
      await init();
      const corrupt = window.__corruptKeys || [];
      const keys = (await ImgStore.backupKeys()).map(String);
      if (!keys.includes('auto')) return;
      const auto = await ImgStore.backupGet('auto');
      if (!auto || !auto.data) return;
      const liveSummary = summarize(collect());
      const snapCount = (auto.counts && (auto.counts.trades + auto.counts.logs)) || 0;
      const liveCount = liveSummary.trades + liveSummary.logs;
      const hadCorruptData = corrupt.some(k => DATA_KEYS.includes(k));
      const storageWasWiped = window.__storageWasEmpty === true && liveCount === 0 && snapCount > 0;
      if (!hadCorruptData && !storageWasWiped) return;
      await setManyAsync(auto.data);
      await flush();
      sessionStorage.setItem('tp_recovered', JSON.stringify(auto.counts || {}));
      location.reload();
    } catch (e) { console.warn('recovery check failed', e); }
  }

  // ── on-screen banner (stays until dismissed) ───────────────
  function showBanner(msg, kind) {
    let host = document.getElementById('app-alerts');
    if (!host) {
      host = document.createElement('div');
      host.id = 'app-alerts';
      host.setAttribute('role', 'alert');
      document.body.appendChild(host);
    }
    const item = document.createElement('div');
    item.className = 'app-alert ' + (kind || 'info');
    const text = document.createElement('span');
    text.textContent = msg;
    const close = document.createElement('button');
    close.type = 'button';
    close.setAttribute('aria-label', 'Dismiss');
    close.textContent = '✕';
    close.onclick = () => item.remove();
    item.append(text, close);
    host.appendChild(item);
    return item;
  }

  // ── global safety nets ─────────────────────────────────────
  let _lastErr = 0;
  function reportError(e) {
    console.error(e);
    if (_isQuota(e)) {
      showBanner('Browser storage is full — export a backup from Settings and free some space.', 'error');
      return;
    }
    const now = Date.now();
    if (now - _lastErr > 8000) { _lastErr = now; try { showToast('⚠️ Something went wrong — your data is safe. Details are in the console.'); } catch (x) {} }
  }
  function _isQuota(e) { return !!e && (e.name === 'QuotaExceededError' || /quota/i.test(String(e.message || e))); }
  window.addEventListener('unhandledrejection', ev => reportError(ev.reason));
  window.addEventListener('error', ev => reportError(ev.error || ev.message));

  // Second tab open? Fallback listener if running in localStorage mode.
  window.addEventListener('storage', ev => {
    if (DATA_KEYS.includes(ev.key) && !window.__reloadWarned) {
      window.__reloadWarned = true;
      showBanner('Your data changed in another tab. Reload this tab before editing, otherwise one of the tabs will overwrite the other.', 'warn');
    }
  });

  // Flush a snapshot when the page is hidden/closed
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { clearTimeout(_timer); snapshot('auto'); } });

  return {
    init, get, set, setAsync, setManyAsync, setJson, remove, clearData, flush,
    touch, snapshot, listSnapshots, restoreSnapshot, recoverIfNeeded,
    estimate, requestPersistent, refreshMeter, showBanner, collect, summarize,
    isHydrated: () => _hydrated,
    DATA_KEYS, SETTING_KEYS
  };
})();
