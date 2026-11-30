// ============================================================
// GOOGLE DRIVE SYNC — Client-side Firebase Auth + Drive API v3
//
// Stores journal data in a dedicated Google Drive folder:
//   Body's Trades Sync/
//     ├── journal-data.json   (strategies, trades, logs, tags, checklists, emotions, settings)
//     └── images/             (individual chart screenshots, synced incrementally)
//
// Security:
//   • Least-privilege scope: drive.file (accesses ONLY files created by this app)
//   • Access token is cached strictly in memory (never localStorage / sessionStorage)
//   • Every mutating or destructive Drive API operation requires explicit user confirmation
// ============================================================

const GoogleDriveSync = (() => {
  const SCOPES = [
    'https://www.googleapis.com/auth/drive.file'
  ];

  const FIREBASE_APP_CDN = 'https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js';
  const FIREBASE_AUTH_CDN = 'https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js';
  const DRIVE_API = 'https://www.googleapis.com/drive/v3';
  const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3';
  const DRIVE_FOLDER_NAME = "Body's Trades Sync";
  const DRIVE_IMAGES_FOLDER = 'images';
  const DRIVE_DATA_FILE = 'journal-data.json';
  const LAST_SYNC_KEY = 'tp_last_gdrive_sync';

  // Strictly in-memory OAuth state (NEVER persisted to localStorage / sessionStorage)
  let _cachedAccessToken = null;
  let _currentUser = null;
  let _isSigningIn = false;
  let _authInitPromise = null;
  let _firebaseAuth = null;
  let _firebaseAuthMod = null;
  let _googleProvider = null;
  let _remoteStatus = null; // { folderId, dataFile, imagesFolderId, imageCount, checkedAt }
  let _pendingDrivePull = null; // { payload, remoteImages, referencedKeys, missingKeys }
  let _busy = false;

  // ── Pure helpers (also unit-tested in Node) ────────────────────────────────
  function escapeDriveQuery(str) {
    return String(str == null ? '' : str)
      .replace(/\\/g, '\\\\')
      .replace(/'/g, "\\'");
  }

  function buildDriveJournalPayload(localData) {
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
      syncedAt: new Date().toISOString(),
      counts: {
        strategies: data.accounts.length,
        trades,
        journalDays: Object.keys(data.dailyLogs).length,
        tags: data.tags.length
      },
      data,
      settings
    };
  }

  function validateDriveJournalPayload(obj) {
    if (!obj || typeof obj !== 'object') return { ok: false, error: 'Invalid JSON payload' };
    if (obj.app !== 'bodys-trades') return { ok: false, error: 'File is not a Body\'s Trades sync file' };
    if (obj.formatVersion && obj.formatVersion > 1) return { ok: false, error: 'Sync file was created by a newer version of the app' };
    if (!obj.data || !Array.isArray(obj.data.accounts)) return { ok: false, error: 'Sync file is missing strategy data' };
    return { ok: true };
  }

  function diffDriveImages(localKeys, remoteFiles) {
    const localSet = new Set((localKeys || []).map(String).filter(Boolean));
    const remoteMap = new Map();
    (remoteFiles || []).forEach(f => {
      if (!f || !f.id) return;
      const key = (f.appProperties && f.appProperties.imgKey) || f.name;
      if (key && !remoteMap.has(key)) remoteMap.set(key, f);
    });
    const toUpload = [];
    localSet.forEach(k => { if (!remoteMap.has(k)) toUpload.push(k); });
    const toDownload = [];
    const orphans = [];
    remoteMap.forEach((file, key) => {
      if (!localSet.has(key)) orphans.push({ key, file });
    });
    // For pull: caller passes neededKeys as localKeys to find remote files to download
    localSet.forEach(k => {
      if (remoteMap.has(k)) toDownload.push({ key: k, file: remoteMap.get(k) });
    });
    return { toUpload, toDownload, orphans, remoteMap };
  }

  // ── Firebase Auth initialization (client-side only) ────────────────────────
  async function _ensureFirebaseAuth() {
    if (_firebaseAuth && _firebaseAuthMod && _googleProvider) return true;
    if (_authInitPromise) return _authInitPromise;
    _authInitPromise = (async () => {
      try {
        const cfgRes = await fetch('firebase-applet-config.json', { cache: 'no-cache' });
        if (!cfgRes.ok) throw new Error('Firebase configuration file not found');
        const firebaseConfig = await cfgRes.json();

        const [appMod, authMod] = await Promise.all([
          import(FIREBASE_APP_CDN),
          import(FIREBASE_AUTH_CDN)
        ]);

        const existingApps = appMod.getApps ? appMod.getApps() : [];
        const app = existingApps.length ? existingApps[0] : appMod.initializeApp(firebaseConfig);
        const auth = authMod.getAuth(app);
        const provider = new authMod.GoogleAuthProvider();
        SCOPES.forEach(scope => provider.addScope(scope));

        _firebaseAuth = auth;
        _firebaseAuthMod = authMod;
        _googleProvider = provider;

        authMod.onAuthStateChanged(auth, user => {
          if (user) {
            _currentUser = user;
            if (!_cachedAccessToken && !_isSigningIn) {
              // User has a Firebase session from an earlier visit, but no in-memory Drive token yet.
              // Keep _cachedAccessToken = null so the UI prompts them to reconnect Google Drive.
              _cachedAccessToken = null;
            }
          } else {
            _currentUser = null;
            _cachedAccessToken = null;
            _remoteStatus = null;
          }
          renderCard();
          _updateSidebarSyncBadge();
        });

        return true;
      } catch (e) {
        console.warn('Google Drive auth init failed:', e);
        _authInitPromise = null;
        return false;
      }
    })();
    return _authInitPromise;
  }

  function isConnected() {
    return !!(_currentUser && _cachedAccessToken);
  }

  function _updateSidebarSyncBadge() {
    if (typeof setSyncStatus !== 'function') return;
    if (isConnected()) {
      setSyncStatus('connected', 'Google Drive connected');
    } else if (typeof supabaseClient !== 'undefined' && supabaseClient) {
      setSyncStatus('connected', 'Connected to Supabase');
    } else {
      setSyncStatus('', 'Not configured');
    }
  }

  function _clearLog() {
    const el = document.getElementById('gdrive-sync-log');
    if (el) el.innerHTML = '';
  }

  function _addLog(msg) {
    const el = document.getElementById('gdrive-sync-log');
    if (!el) return;
    const line = document.createElement('div');
    line.textContent = msg;
    el.appendChild(line);
  }

  function _setBusy(busy, label) {
    _busy = busy;
    const ids = ['btn-gdrive-push', 'btn-gdrive-pull', 'btn-gdrive-refresh', 'btn-gdrive-clean', 'btn-gdrive-signin', 'btn-gdrive-signout'];
    ids.forEach(id => {
      const btn = document.getElementById(id);
      if (btn) btn.disabled = busy;
    });
    const statusEl = document.getElementById('gdrive-live-state');
    if (statusEl) {
      statusEl.textContent = busy ? (label || 'Syncing…') : '';
      statusEl.style.display = busy ? '' : 'none';
    }
  }

  async function signIn() {
    if (_busy) return;
    _setBusy(true, 'Signing in…');
    try {
      const ok = await _ensureFirebaseAuth();
      if (!ok) {
        showToast('❌ Could not load Google Sign-In. Check your internet connection.');
        return;
      }
      _isSigningIn = true;
      const result = await _firebaseAuthMod.signInWithPopup(_firebaseAuth, _googleProvider);
      const credential = _firebaseAuthMod.GoogleAuthProvider.credentialFromResult(result);
      if (!credential || !credential.accessToken) {
        throw new Error('Google did not return a Drive access token. Please try again.');
      }
      _cachedAccessToken = credential.accessToken;
      _currentUser = result.user;
      renderCard();
      _updateSidebarSyncBadge();
      showToast('✅ Signed in to Google Drive');
      await refreshStatus(true);
    } catch (e) {
      console.error('Google Sign-In failed:', e);
      if (e && (e.code === 'auth/popup-closed-by-user' || e.code === 'auth/cancelled-popup-request')) {
        showToast('Sign-in cancelled');
      } else {
        showToast('❌ Google sign-in failed: ' + (e.message || e));
      }
    } finally {
      _isSigningIn = false;
      _setBusy(false);
      renderCard();
    }
  }

  async function signOut() {
    if (_busy) return;
    try {
      if (_firebaseAuth) await _firebaseAuth.signOut();
    } catch (e) {
      console.warn('Sign out warning:', e);
    }
    _cachedAccessToken = null;
    _currentUser = null;
    _remoteStatus = null;
    _pendingDrivePull = null;
    _clearLog();
    renderCard();
    _updateSidebarSyncBadge();
    showToast('Signed out of Google Drive');
  }

  // ── Google Drive v3 REST helpers ───────────────────────────────────────────
  async function _driveFetch(url, opts) {
    if (!_cachedAccessToken) {
      throw new Error('Please sign in with Google first');
    }
    const headers = Object.assign({}, (opts && opts.headers) || {}, {
      Authorization: 'Bearer ' + _cachedAccessToken
    });
    const res = await fetch(url, Object.assign({}, opts || {}, { headers }));
    if (res.status === 401) {
      _cachedAccessToken = null;
      renderCard();
      _updateSidebarSyncBadge();
      throw new Error('Google Drive session expired — please click "Sign in with Google" to reconnect.');
    }
    if (!res.ok) {
      let msg = 'Google Drive request failed (' + res.status + ')';
      try {
        const errBody = await res.json();
        if (errBody && errBody.error && errBody.error.message) msg = errBody.error.message;
      } catch (_) {}
      throw new Error(msg);
    }
    return res;
  }

  async function _findFolder(name, parentId) {
    const qParts = [
      "mimeType = 'application/vnd.google-apps.folder'",
      "name = '" + escapeDriveQuery(name) + "'",
      'trashed = false'
    ];
    if (parentId) qParts.push("'" + escapeDriveQuery(parentId) + "' in parents");
    const params = new URLSearchParams({
      q: qParts.join(' and '),
      fields: 'files(id, name, modifiedTime)',
      spaces: 'drive',
      pageSize: '10'
    });
    const res = await _driveFetch(DRIVE_API + '/files?' + params.toString());
    const data = await res.json();
    return (data.files && data.files[0]) || null;
  }

  async function _createFolder(name, parentId) {
    const meta = { name, mimeType: 'application/vnd.google-apps.folder' };
    if (parentId) meta.parents = [parentId];
    const res = await _driveFetch(DRIVE_API + '/files?fields=id,name,modifiedTime', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(meta)
    });
    return res.json();
  }

  async function _findFile(name, parentId) {
    const q = [
      "name = '" + escapeDriveQuery(name) + "'",
      "'" + escapeDriveQuery(parentId) + "' in parents",
      'trashed = false'
    ].join(' and ');
    const params = new URLSearchParams({
      q,
      fields: 'files(id, name, size, modifiedTime)',
      spaces: 'drive',
      pageSize: '5'
    });
    const res = await _driveFetch(DRIVE_API + '/files?' + params.toString());
    const data = await res.json();
    return (data.files && data.files[0]) || null;
  }

  async function _listFilesInFolder(folderId) {
    const all = [];
    let pageToken = '';
    do {
      const params = new URLSearchParams({
        q: "'" + escapeDriveQuery(folderId) + "' in parents and trashed = false",
        fields: 'nextPageToken, files(id, name, mimeType, size, modifiedTime, appProperties)',
        spaces: 'drive',
        pageSize: '1000'
      });
      if (pageToken) params.set('pageToken', pageToken);
      const res = await _driveFetch(DRIVE_API + '/files?' + params.toString());
      const data = await res.json();
      if (Array.isArray(data.files)) all.push(...data.files);
      pageToken = data.nextPageToken || '';
    } while (pageToken);
    return all;
  }

  async function _uploadJsonFile(name, parentId, existingFileId, jsonText) {
    if (existingFileId) {
      const res = await _driveFetch(DRIVE_UPLOAD_API + '/files/' + encodeURIComponent(existingFileId) + '?uploadType=media&fields=id,name,size,modifiedTime', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json; charset=UTF-8' },
        body: jsonText
      });
      return res.json();
    }
    const meta = { name, parents: [parentId], mimeType: 'application/json' };
    const form = new FormData();
    form.append('metadata', new Blob([JSON.stringify(meta)], { type: 'application/json' }));
    form.append('file', new Blob([jsonText], { type: 'application/json' }));
    const res = await _driveFetch(DRIVE_UPLOAD_API + '/files?uploadType=multipart&fields=id,name,size,modifiedTime', {
      method: 'POST',
      body: form
    });
    return res.json();
  }

  async function _uploadImageFile(imgKey, dataUrl, imagesFolderId) {
    const m = /^data:([^;,]+)/.exec(dataUrl || '');
    const mimeType = m ? m[1] : 'image/png';
    const blob = await fetch(dataUrl).then(r => r.blob());
    const meta = {
      name: imgKey,
      parents: [imagesFolderId],
      mimeType,
      appProperties: { imgKey }
    };
    const form = new FormData();
    form.append('metadata', new Blob([JSON.stringify(meta)], { type: 'application/json' }));
    form.append('file', blob);
    const res = await _driveFetch(DRIVE_UPLOAD_API + '/files?uploadType=multipart&fields=id,name,size', {
      method: 'POST',
      body: form
    });
    return res.json();
  }

  async function _downloadJsonFile(fileId) {
    const res = await _driveFetch(DRIVE_API + '/files/' + encodeURIComponent(fileId) + '?alt=media');
    return res.json();
  }

  async function _downloadImageAsDataUrl(fileId) {
    const res = await _driveFetch(DRIVE_API + '/files/' + encodeURIComponent(fileId) + '?alt=media');
    const blob = await res.blob();
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error || new Error('Failed to decode downloaded image'));
      reader.readAsDataURL(blob);
    });
  }

  async function _deleteFile(fileId) {
    await _driveFetch(DRIVE_API + '/files/' + encodeURIComponent(fileId), { method: 'DELETE' });
  }

  // ── Inspect local image keys referenced by current data ────────────────────
  function _collectAllReferencedImageKeys(acList, logsMap) {
    const keys = new Set();
    (acList || []).forEach(ac => {
      (ac.trades || []).forEach(t => {
        if (typeof collectImageKeys === 'function') {
          collectImageKeys(t.charts).forEach(k => keys.add(k));
        }
      });
    });
    Object.values(logsMap || {}).forEach(l => {
      if (typeof collectImageKeys === 'function') {
        collectImageKeys(l.timeframeData).forEach(k => keys.add(k));
      }
    });
    return [...keys];
  }

  // ── Read-only remote status check ──────────────────────────────────────────
  async function refreshStatus(silent) {
    if (!isConnected()) {
      if (!silent) showToast('Sign in with Google first');
      return null;
    }
    if (!silent) _setBusy(true, 'Checking Google Drive…');
    try {
      const rootFolder = await _findFolder(DRIVE_FOLDER_NAME, null);
      if (!rootFolder) {
        _remoteStatus = { folderId: null, dataFile: null, imagesFolderId: null, remoteImages: [], checkedAt: Date.now() };
      } else {
        const [dataFile, imgFolder] = await Promise.all([
          _findFile(DRIVE_DATA_FILE, rootFolder.id),
          _findFolder(DRIVE_IMAGES_FOLDER, rootFolder.id)
        ]);
        const remoteImages = imgFolder ? await _listFilesInFolder(imgFolder.id) : [];
        _remoteStatus = {
          folderId: rootFolder.id,
          dataFile,
          imagesFolderId: imgFolder ? imgFolder.id : null,
          remoteImages,
          checkedAt: Date.now()
        };
      }
      renderCard();
      return _remoteStatus;
    } catch (e) {
      console.error('Drive status check failed:', e);
      if (!silent) showToast('❌ ' + (e.message || e));
      return null;
    } finally {
      if (!silent) _setBusy(false);
    }
  }

  // ── Push local data + new chart screenshots to Google Drive ────────────────
  async function pushToDrive() {
    if (_busy) return;
    if (!isConnected()) { showToast('Sign in with Google first'); return; }

    _setBusy(true, 'Checking Google Drive…');
    let status;
    try {
      status = await refreshStatus(true);
    } finally {
      _setBusy(false);
    }
    if (!status) return;

    const localData = (typeof _parseLocal === 'function') ? _parseLocal() : { accounts, dailyLogs, calendarDayColors, tags: getAllTags(), customEmotions: getCustomEmotions(), currentAccountId, settings: {} };
    const payload = buildDriveJournalPayload(localData);
    const localImgKeys = _collectAllReferencedImageKeys(payload.data.accounts, payload.data.dailyLogs);
    const { toUpload } = diffDriveImages(localImgKeys, status.remoteImages || []);

    const plural = (n, s, p) => n + ' ' + (n === 1 ? s : (p || s + 's'));
    const actionDesc = status.dataFile
      ? `Update '${DRIVE_DATA_FILE}' in your '${DRIVE_FOLDER_NAME}' Google Drive folder (overwriting the previous cloud file)`
      : `Create the '${DRIVE_FOLDER_NAME}' folder and upload '${DRIVE_DATA_FILE}' to your Google Drive`;

    // MANDATORY explicit confirmation before any mutating Drive operation
    const confirmed = await showConfirm({
      icon: 'alert',
      title: status.dataFile ? 'Update Google Drive sync?' : 'Upload journal to Google Drive?',
      message: `${actionDesc} with ${plural(payload.counts.strategies, 'strategy', 'strategies')}, ${plural(payload.counts.trades, 'trade')}, ${plural(payload.counts.journalDays, 'journal day')}, and ${plural(toUpload.length, 'new chart screenshot')}?`,
      okLabel: status.dataFile ? 'Update Drive' : 'Upload to Drive',
      okDanger: false
    });
    if (!confirmed) return;

    _clearLog();
    _setBusy(true, 'Uploading to Google Drive…');
    if (typeof setSyncStatus === 'function') setSyncStatus('syncing', 'Syncing to Drive…');

    try {
      _addLog('Connecting to Google Drive…');
      let folderId = status.folderId;
      if (!folderId) {
        const created = await _createFolder(DRIVE_FOLDER_NAME, null);
        folderId = created.id;
        _addLog(`Created folder "${DRIVE_FOLDER_NAME}"`);
      }

      // Upload new chart screenshots incrementally
      let uploadedImgs = 0;
      let skippedImgs = localImgKeys.length - toUpload.length;
      let failedImgs = 0;
      if (toUpload.length > 0) {
        let imagesFolderId = status.imagesFolderId;
        if (!imagesFolderId) {
          const createdImgFolder = await _createFolder(DRIVE_IMAGES_FOLDER, folderId);
          imagesFolderId = createdImgFolder.id;
        }
        _addLog(`Uploading ${toUpload.length} new chart screenshot(s)…`);
        for (let i = 0; i < toUpload.length; i++) {
          const key = toUpload[i];
          try {
            const dataUrl = await ImgStore.getDataUrl(key);
            if (!dataUrl) { failedImgs++; continue; }
            await _uploadImageFile(key, dataUrl, imagesFolderId);
            uploadedImgs++;
          } catch (imgErr) {
            console.warn('Failed to upload chart image to Drive:', key, imgErr);
            failedImgs++;
          }
        }
      }
      _addLog(`Chart screenshots: ${uploadedImgs} uploaded, ${skippedImgs} already in Drive${failedImgs ? `, ${failedImgs} failed` : ''}`);

      // Upload journal-data.json
      const jsonText = JSON.stringify(payload);
      await _uploadJsonFile(DRIVE_DATA_FILE, folderId, status.dataFile ? status.dataFile.id : null, jsonText);
      _addLog(`Saved ${DRIVE_DATA_FILE} (${formatBytes(jsonText.length)} · ${plural(payload.counts.trades, 'trade')}, ${plural(payload.counts.journalDays, 'journal day')})`);

      Persist.set(LAST_SYNC_KEY, String(Date.now()));
      await refreshStatus(true);

      if (failedImgs) {
        if (typeof setSyncStatus === 'function') setSyncStatus('error', 'Synced with image errors');
        showToast(`⚠️ Synced to Google Drive, but ${failedImgs} image(s) failed`);
      } else {
        if (typeof setSyncStatus === 'function') setSyncStatus('connected', 'Google Drive synced', 2500);
        _addLog('Google Drive sync complete.');
        showToast('✅ Synced to Google Drive');
      }
    } catch (e) {
      console.error('Push to Google Drive failed:', e);
      _addLog('Error: ' + (e.message || e));
      if (typeof setSyncStatus === 'function') setSyncStatus('error', 'Drive sync error');
      showToast('❌ Drive push failed: ' + (e.message || e));
    } finally {
      _setBusy(false);
      renderCard();
    }
  }

  // ── Pull journal + missing screenshots from Google Drive ───────────────────
  async function pullFromDrive() {
    if (_busy) return;
    if (!isConnected()) { showToast('Sign in with Google first'); return; }

    _clearLog();
    _setBusy(true, 'Reading Google Drive…');
    if (typeof setSyncStatus === 'function') setSyncStatus('syncing', 'Checking Drive…');

    try {
      const status = await refreshStatus(true);
      if (!status || !status.dataFile) {
        _addLog(`No "${DRIVE_DATA_FILE}" file found in Google Drive yet.`);
        showToast('No Google Drive sync file found yet — click Push to Drive first.');
        _updateSidebarSyncBadge();
        return;
      }

      _addLog(`Downloading ${DRIVE_DATA_FILE}…`);
      const payload = await _downloadJsonFile(status.dataFile.id);
      const valid = validateDriveJournalPayload(payload);
      if (!valid.ok) throw new Error(valid.error);

      const referencedKeys = _collectAllReferencedImageKeys(payload.data.accounts, payload.data.dailyLogs);
      const { toDownload } = diffDriveImages(referencedKeys, status.remoteImages || []);

      // Check which remote images are missing locally
      const missingDownloads = [];
      for (const item of toDownload) {
        if (!(await ImgStore.has(item.key))) missingDownloads.push(item);
      }

      _pendingDrivePull = {
        payload,
        remoteImages: status.remoteImages || [],
        referencedKeys,
        missingDownloads
      };

      const c = payload.counts || (typeof _countsOf === 'function' ? _countsOf(payload.data) : { strategies: payload.data.accounts.length, trades: 0, journalDays: Object.keys(payload.data.dailyLogs || {}).length });
      const syncedAtStr = payload.syncedAt ? new Date(payload.syncedAt).toLocaleString() : (status.dataFile.modifiedTime ? new Date(status.dataFile.modifiedTime).toLocaleString() : '');

      // Open the existing Import Preview modal in Drive mode (lets user choose Merge or Replace)
      const summaryEl = document.getElementById('import-summary');
      const modalEl = document.getElementById('import-modal');
      if (summaryEl && modalEl) {
        summaryEl.innerHTML =
          `<div class="import-file">Google Drive · ${esc(DRIVE_FOLDER_NAME)}/${esc(DRIVE_DATA_FILE)}</div>` +
          `<div class="import-grid">` +
          `<div><b>${c.strategies}</b><span>strategies</span></div>` +
          `<div><b>${c.trades}</b><span>trades</span></div>` +
          `<div><b>${c.journalDays}</b><span>journal days</span></div>` +
          `<div><b>${toDownload.length}</b><span>images (${missingDownloads.length} new)</span></div></div>` +
          `<div class="import-date">${syncedAtStr ? 'Last synced ' + esc(syncedAtStr) : ''}</div>`;
        modalEl.dataset.source = 'gdrive';
        modalEl.classList.add('open');
      }
      _updateSidebarSyncBadge();
    } catch (e) {
      console.error('Pull from Google Drive failed:', e);
      _addLog('Error: ' + (e.message || e));
      if (typeof setSyncStatus === 'function') setSyncStatus('error', 'Drive pull failed');
      showToast('❌ Drive pull failed: ' + (e.message || e));
    } finally {
      _setBusy(false);
    }
  }

  async function applyPendingPull(mode) {
    const pending = _pendingDrivePull;
    if (!pending) return false;
    const btns = document.querySelectorAll('#import-modal button');
    btns.forEach(b => { b.disabled = true; });
    _setBusy(true, 'Restoring from Google Drive…');
    if (typeof setSyncStatus === 'function') setSyncStatus('syncing', 'Restoring from Drive…');

    try {
      await Persist.snapshot('before drive pull');

      // 1) Download only images not already present locally in IndexedDB
      let imgDone = 0;
      let imgFailed = 0;
      const toFetch = pending.missingDownloads || [];
      if (toFetch.length) {
        _addLog(`Downloading ${toFetch.length} chart screenshot(s) from Google Drive…`);
        for (const item of toFetch) {
          try {
            const dataUrl = await _downloadImageAsDataUrl(item.file.id);
            await ImgStore.put(item.key, dataUrl);
            imgDone++;
          } catch (e) {
            console.warn('Image download from Drive failed:', item.key, e);
            imgFailed++;
          }
        }
      }

      // 2) Merge or Replace local journal data cleanly via Persist (IndexedDB)
      const cur = (typeof _parseLocal === 'function') ? _parseLocal() : { accounts, dailyLogs, calendarDayColors, tags: getAllTags(), customEmotions: getCustomEmotions(), currentAccountId, settings: {} };
      const inc = pending.payload.data;
      let nextAccounts, nextLogs, nextColors, nextTags, nextEmotions, summary;

      if (mode === 'replace') {
        nextAccounts = inc.accounts || [];
        nextLogs = inc.dailyLogs || {};
        nextColors = inc.calendarDayColors || {};
        nextTags = inc.tags || [];
        nextEmotions = inc.customEmotions || [];
        summary = `Restored from Google Drive${imgDone ? ` (+${imgDone} images)` : ''}`;
      } else {
        const m = _mergeData(cur, inc);
        nextAccounts = m.accounts;
        nextLogs = m.dailyLogs;
        nextColors = m.calendarDayColors;
        nextTags = m.tags;
        nextEmotions = m.customEmotions || [];
        summary = `Merged from Drive: ${m.addedTrades} trades, ${m.addedLogs} journal days${imgDone ? `, ${imgDone} images` : ''} added`;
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
      if (!ok) throw new Error('Could not save synced data to browser storage');

      if (mode === 'replace') {
        for (const k of [...Persist.DATA_KEYS, ...Persist.SETTING_KEYS]) {
          if (!Object.prototype.hasOwnProperty.call(nextMap, k)) {
            try { await Persist.remove(k); } catch (_) {}
          }
        }
      }

      Persist.set(LAST_SYNC_KEY, String(Date.now()));
      await Persist.flush();
      _pendingDrivePull = null;
      sessionStorage.setItem('tp_import_done', imgFailed ? `${summary} (${imgFailed} images failed)` : summary);
      location.reload();
      return true;
    } catch (e) {
      console.error('Drive restore failed:', e);
      showToast('❌ Drive restore failed: ' + (e.message || e));
      btns.forEach(b => { b.disabled = false; });
      _setBusy(false);
      return false;
    }
  }

  function clearPendingPull() {
    _pendingDrivePull = null;
  }

  // ── Clean unused chart screenshots in Google Drive (with confirmation) ─────
  async function cleanupOrphanImages() {
    if (_busy) return;
    if (!isConnected()) { showToast('Sign in with Google first'); return; }

    _setBusy(true, 'Scanning Google Drive images…');
    let status;
    try {
      status = await refreshStatus(true);
    } finally {
      _setBusy(false);
    }
    if (!status || !status.remoteImages || !status.remoteImages.length) {
      showToast('No chart screenshots stored in Google Drive');
      return;
    }

    const localData = (typeof _parseLocal === 'function') ? _parseLocal() : { accounts, dailyLogs };
    const activeKeys = _collectAllReferencedImageKeys(localData.accounts, localData.dailyLogs);
    const { orphans } = diffDriveImages(activeKeys, status.remoteImages);

    if (!orphans.length) {
      showToast('All Google Drive chart screenshots are in use');
      return;
    }

    // MANDATORY explicit confirmation before deleting Drive files
    const confirmed = await showConfirm({
      icon: 'trash',
      title: 'Delete unused Google Drive images?',
      message: `Permanently delete ${orphans.length} unused chart screenshot(s) from '${DRIVE_FOLDER_NAME}/${DRIVE_IMAGES_FOLDER}' in your Google Drive? Your local trades and active screenshots will not be affected.`,
      okLabel: `Delete ${orphans.length} file${orphans.length === 1 ? '' : 's'}`,
      okDanger: true
    });
    if (!confirmed) return;

    _clearLog();
    _setBusy(true, 'Deleting unused images…');
    try {
      let deleted = 0;
      for (const item of orphans) {
        try {
          await _deleteFile(item.file.id);
          deleted++;
        } catch (e) {
          console.warn('Failed to delete Drive image:', item.file.id, e);
        }
      }
      _addLog(`Removed ${deleted} unused chart screenshot(s) from Google Drive.`);
      await refreshStatus(true);
      showToast(`🗑️ Deleted ${deleted} unused image(s) from Google Drive`);
    } catch (e) {
      _addLog('Error: ' + (e.message || e));
      showToast('❌ Cleanup failed: ' + (e.message || e));
    } finally {
      _setBusy(false);
      renderCard();
    }
  }

  // ── Settings card renderer ─────────────────────────────────────────────────
  function _formatAgo(ts) {
    if (!ts) return '';
    const s = Math.max(0, (Date.now() - ts) / 1000);
    if (s < 90) return 'just now';
    if (s < 3600) return Math.round(s / 60) + ' min ago';
    if (s < 86400) return Math.round(s / 3600) + ' h ago';
    return Math.round(s / 86400) + ' days ago';
  }

  function renderCard() {
    const authBox = document.getElementById('gdrive-auth-box');
    const signedInBox = document.getElementById('gdrive-connected-box');
    const pillEl = document.getElementById('gdrive-status-pill');
    const userNameEl = document.getElementById('gdrive-user-name');
    const userEmailEl = document.getElementById('gdrive-user-email');
    const userAvatarEl = document.getElementById('gdrive-user-avatar');
    const remoteMetaEl = document.getElementById('gdrive-remote-meta');
    const reconnectNoteEl = document.getElementById('gdrive-reconnect-note');

    if (!authBox || !signedInBox) return;

    const connected = isConnected();
    authBox.style.display = connected ? 'none' : '';
    signedInBox.style.display = connected ? '' : 'none';

    if (reconnectNoteEl) {
      reconnectNoteEl.style.display = (!connected && _currentUser) ? '' : 'none';
    }

    const lastSync = parseInt(localStorage.getItem(LAST_SYNC_KEY) || '0', 10);

    if (pillEl) {
      if (connected) {
        pillEl.textContent = lastSync ? 'Synced ' + _formatAgo(lastSync) : 'Connected to Drive';
        pillEl.className = 'backup-last';
      } else {
        pillEl.textContent = _currentUser ? 'Reconnect required' : 'Not connected';
        pillEl.className = 'backup-last stale';
      }
    }

    if (connected && _currentUser) {
      const name = _currentUser.displayName || 'Google Account';
      const email = _currentUser.email || '';
      if (userNameEl) userNameEl.textContent = name;
      if (userEmailEl) userEmailEl.textContent = email;
      if (userAvatarEl) {
        if (_currentUser.photoURL) {
          userAvatarEl.innerHTML = `<img src="${esc(_currentUser.photoURL)}" alt="" referrerpolicy="no-referrer">`;
        } else {
          userAvatarEl.textContent = (name[0] || 'G').toUpperCase();
        }
      }
      if (remoteMetaEl) {
        if (!_remoteStatus) {
          remoteMetaEl.textContent = `Folder: "${DRIVE_FOLDER_NAME}" · Click Refresh Status to check your Drive backup.`;
        } else if (!_remoteStatus.dataFile) {
          remoteMetaEl.textContent = `No sync file in Google Drive yet — click Push to Drive to create "${DRIVE_FOLDER_NAME}".`;
        } else {
          const mod = _remoteStatus.dataFile.modifiedTime ? new Date(_remoteStatus.dataFile.modifiedTime).toLocaleString() : 'unknown';
          const sz = formatBytes(Number(_remoteStatus.dataFile.size) || 0);
          const imgN = (_remoteStatus.remoteImages || []).length;
          remoteMetaEl.textContent = `Drive folder "${DRIVE_FOLDER_NAME}" · Last cloud save: ${mod} · ${sz} data · ${imgN} chart screenshot${imgN === 1 ? '' : 's'}`;
        }
      }
    }
  }

  function init() {
    renderCard();
    _ensureFirebaseAuth();
  }

  return {
    SCOPES,
    DRIVE_FOLDER_NAME,
    DRIVE_DATA_FILE,
    init,
    signIn,
    signOut,
    isConnected,
    refreshStatus,
    pushToDrive,
    pullFromDrive,
    applyPendingPull,
    clearPendingPull,
    cleanupOrphanImages,
    renderCard,
    escapeDriveQuery,
    buildDriveJournalPayload,
    validateDriveJournalPayload,
    diffDriveImages
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    escapeDriveQuery: GoogleDriveSync.escapeDriveQuery,
    buildDriveJournalPayload: GoogleDriveSync.buildDriveJournalPayload,
    validateDriveJournalPayload: GoogleDriveSync.validateDriveJournalPayload,
    diffDriveImages: GoogleDriveSync.diffDriveImages,
    SCOPES: GoogleDriveSync.SCOPES
  };
}
