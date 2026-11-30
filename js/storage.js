// ============================================================
// STORAGE SAFETY — quota-safe writes, simple safety copies, crash recovery
//
// Keeps at most 2 snapshots in IndexedDB:
//   auto : latest non-empty state (used to recover if localStorage is wiped/corrupt)
//   prev : last snapshot taken right before a risky action (pull, import, clear, restore)
// ============================================================
const Persist = (() => {
  const LS_LIMIT = 5 * 1024 * 1024;
  const DATA_KEYS = ['tp_accounts', 'tp_daily_logs', 'tp_calendar_day_colors', 'tp_all_tags', 'tp_current_strategy_id'];
  const SETTING_KEYS = ['tp_theme', 'tp_theme_name', 'tp_fx_enabled', 'tp_effect_override', 'tp_be_threshold', 'tp_sidebar_collapsed', 'tp_bg'];
  let _timer = null;
  let _warnedFull = false;

  // localStorage.setItem that can't throw. Returns true when the value was written.
  function set(key, value) {
    try {
      localStorage.setItem(key, value);
      return true;
    } catch (e) {
      console.error('localStorage write failed for', key, e);
      if (!_warnedFull) {
        _warnedFull = true;
        showBanner('Browser storage is full — your latest change was NOT saved. Download a backup from Settings.', 'error');
      }
      return false;
    }
  }

  function setJson(key, obj) { return set(key, JSON.stringify(obj)); }

  // ── usage meter ────────────────────────────────────────────
  function localUsage() {
    let bytes = 0;
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        bytes += (k.length + (localStorage.getItem(k) || '').length) * 2;
      }
    } catch (e) {}
    return bytes;
  }

  async function estimate() {
    const out = { local: localUsage(), localLimit: LS_LIMIT, images: 0, imageCount: 0 };
    try { const r = await ImgStore.totalBytes(); out.images = r.bytes; out.imageCount = r.count; } catch (e) {}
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
      const used = localUsage();
      if (used > LS_LIMIT * 0.85 && !_warnedFull) {
        _warnedFull = true;
        showBanner('Browser storage is ' + Math.round(used / LS_LIMIT * 100) + '% full. Download a backup from Settings.', 'warn');
      }
      if (!el || !el.offsetParent) return;
      const e = await estimate();
      const pct = Math.min(100, Math.round(e.local / e.localLimit * 100));
      el.innerHTML =
        `<div class="meter-row"><span>Data <b>${formatBytes(e.local)}</b> <i>/ 5 MB</i></span>` +
        `<span>Images (${e.imageCount}) <b>${formatBytes(e.images)}</b></span></div>` +
        `<div class="meter"><div class="meter-fill ${pct > 85 ? 'bad' : pct > 60 ? 'mid' : ''}" style="width:${pct}%"></div></div>`;
    }, 200);
  }

  // ── snapshots (just 'auto' + 'prev') ───────────────────────
  function collect() {
    const data = {};
    DATA_KEYS.forEach(k => { try { const v = localStorage.getItem(k); if (v != null) data[k] = v; } catch (e) {} });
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
    DATA_KEYS.forEach(k => {
      if (s.data && Object.prototype.hasOwnProperty.call(s.data, k)) set(k, s.data[k]);
      else { try { localStorage.removeItem(k); } catch (e) {} }
    });
    SETTING_KEYS.forEach(k => {
      if (s.settings && Object.prototype.hasOwnProperty.call(s.settings, k)) set(k, s.settings[k]);
      else { try { localStorage.removeItem(k); } catch (e) {} }
    });
    location.reload();
  }

  // At startup: bring data back if localStorage lost it or it was corrupt.
  async function recoverIfNeeded() {
    try {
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
      Object.entries(auto.data).forEach(([k, v]) => set(k, v));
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

  // Second tab open? Two tabs overwriting each other's localStorage is the classic way to lose data.
  window.addEventListener('storage', ev => {
    if (DATA_KEYS.includes(ev.key) && !window.__reloadWarned) {
      window.__reloadWarned = true;
      showBanner('Your data changed in another tab. Reload this tab before editing, otherwise one of the tabs will overwrite the other.', 'warn');
    }
  });

  // Flush a snapshot when the page is hidden/closed
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { clearTimeout(_timer); snapshot('auto'); } });

  return { set, setJson, touch, snapshot, listSnapshots, restoreSnapshot, recoverIfNeeded,
           estimate, requestPersistent, refreshMeter, showBanner, collect, summarize, DATA_KEYS, SETTING_KEYS };
})();
