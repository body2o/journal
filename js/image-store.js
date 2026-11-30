// ============================================================
// IMAGE STORE — IndexedDB layer (replaces base64 in localStorage)
// All image data lives here. Only string keys travel with trade/log data.
//
//  • imgs     : image bytes   (key -> { buf, type })   (older versions stored a bare ArrayBuffer)
//  • backups  : safety copies of the app data (see storage.js)
//  • kv       : primary journal data key-value records (accounts, logs, tags, emotions, etc.)
//  • handles  : saved FileSystemDirectoryHandle for Local Folder Sync
//
// New images are downscaled / re-encoded before they are stored, which keeps the
// local database, the cloud table and the JSON exports a fraction of their old size.
// ============================================================
const ImgStore = (() => {
  const DB_NAME = 'bt_images';
  const STORE   = 'imgs';
  const BACKUPS = 'backups';
  const KV      = 'kv';
  const HANDLES = 'handles';
  const VERSION = 4;
  let _db = null;
  let _opening = null;

  function open() {
    if (_db) return Promise.resolve(_db);
    if (_opening) return _opening;
    _opening = new Promise((res, rej) => {
      const req = indexedDB.open(DB_NAME, VERSION);
      req.onupgradeneeded = e => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
        if (!db.objectStoreNames.contains(BACKUPS)) db.createObjectStore(BACKUPS);
        if (!db.objectStoreNames.contains(KV)) db.createObjectStore(KV);
        if (!db.objectStoreNames.contains(HANDLES)) db.createObjectStore(HANDLES);
      };
      req.onsuccess = e => {
        _db = e.target.result;
        _db.onversionchange = () => { _db.close(); _db = null; _opening = null; };
        res(_db);
      };
      req.onerror = e => { _opening = null; rej(e.target.error); };
      req.onblocked = () => { _opening = null; rej(new Error('Database is open in another tab — close it and reload.')); };
    });
    return _opening;
  }

  function tx(store, mode) {
    return open().then(db => db.transaction(store, mode).objectStore(store));
  }

  function txWrite(store, fn) {
    return open().then(db => new Promise((res, rej) => {
      const t = db.transaction(store, 'readwrite');
      const st = t.objectStore(store);
      t.oncomplete = () => res();
      t.onerror = () => rej(t.error || new Error('IndexedDB write failed'));
      t.onabort = () => rej(t.error || new Error('IndexedDB transaction aborted'));
      try { fn(st); } catch (e) { try { t.abort(); } catch (_) {} rej(e); }
    }));
  }

  function idbReq(req) {
    return new Promise((res, rej) => {
      req.onsuccess = e => res(e.target.result);
      req.onerror   = e => rej(e.target.error);
    });
  }

  // ── blob: URL cache (so re-rendering never leaks object URLs) ─────────────
  const _urls = new Map();
  const URL_CACHE_MAX = 2000;
  function _cacheUrl(key, url) {
    _urls.set(key, url);
    while (_urls.size > URL_CACHE_MAX) {
      const oldest = _urls.keys().next().value;
      try { URL.revokeObjectURL(_urls.get(oldest)); } catch (e) {}
      _urls.delete(oldest);
    }
  }
  function _dropUrl(key) {
    if (!_urls.has(key)) return;
    try { URL.revokeObjectURL(_urls.get(key)); } catch (e) {}
    _urls.delete(key);
  }

  // ── record helpers (supports the old bare-ArrayBuffer format) ─────────────
  function _unpack(rec) {
    if (!rec) return null;
    if (Object.prototype.toString.call(rec) === '[object ArrayBuffer]') return { buf: rec, type: 'image/png' };
    if (rec.buf) return { buf: rec.buf, type: rec.type || 'image/png' };
    return null;
  }

  async function put(key, dataUrl) {
    const m = /^data:([^;,]+)/.exec(dataUrl || '');
    const type = m ? m[1] : 'image/png';
    const buf = await fetch(dataUrl).then(r => r.arrayBuffer());
    const st = await tx(STORE, 'readwrite');
    await idbReq(st.put({ buf, type }, key));
    _dropUrl(key);
  }

  // Returns a blob: URL the <img> can use directly (cached per key)
  async function get(key) {
    if (_urls.has(key)) {
      const hit = _urls.get(key);
      _urls.delete(key);
      _urls.set(key, hit); // keep LRU order fresh
      return hit;
    }
    const st = await tx(STORE, 'readonly');
    const rec = _unpack(await idbReq(st.get(key)));
    if (rec) {
      const url = URL.createObjectURL(new Blob([rec.buf], { type: rec.type }));
      _cacheUrl(key, url);
      return url;
    }
    // Fallback: if connected to a Local Folder on disk, load directly from <folder>/images/
    if (typeof LocalFolderSync !== 'undefined' && LocalFolderSync.isConnected && LocalFolderSync.isConnected()) {
      const fileBlob = await LocalFolderSync.readImageBlob(key);
      if (fileBlob) {
        const url = URL.createObjectURL(fileBlob);
        _cacheUrl(key, url);
        return url;
      }
    }
    return null;
  }

  async function del(key) {
    const st = await tx(STORE, 'readwrite');
    await idbReq(st.delete(key));
    _dropUrl(key);
  }

  // Does this key exist locally?
  async function has(key) {
    const st = await tx(STORE, 'readonly');
    return (await idbReq(st.count(key))) > 0;
  }

  // Read image back as a base64 dataURL (cloud upload + JSON export)
  async function getDataUrl(key) {
    const st = await tx(STORE, 'readonly');
    const rec = _unpack(await idbReq(st.get(key)));
    let blob = rec ? new Blob([rec.buf], { type: rec.type }) : null;
    if (!blob && typeof LocalFolderSync !== 'undefined' && LocalFolderSync.isConnected && LocalFolderSync.isConnected()) {
      blob = await LocalFolderSync.readImageBlob(key);
    }
    if (!blob) return null;
    return new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(r.result);
      r.onerror = () => rej(r.error);
      r.readAsDataURL(blob);
    });
  }

  async function allKeys() {
    const st = await tx(STORE, 'readonly');
    return idbReq(st.getAllKeys());
  }

  async function clearImages() {
    const st = await tx(STORE, 'readwrite');
    await idbReq(st.clear());
    _urls.forEach(u => { try { URL.revokeObjectURL(u); } catch (e) {} });
    _urls.clear();
  }

  // Total bytes of stored images (walks the store with a cursor, no copies kept)
  async function totalBytes() {
    const st = await tx(STORE, 'readonly');
    return new Promise((res, rej) => {
      let n = 0, size = 0;
      const req = st.openCursor();
      req.onsuccess = e => {
        const c = e.target.result;
        if (!c) return res({ count: n, bytes: size });
        const rec = _unpack(c.value);
        if (rec) { n++; size += rec.buf.byteLength; }
        c.continue();
      };
      req.onerror = e => rej(e.target.error);
    });
  }

  // ── backups store ─────────────────────────────────────────────────────────
  async function backupPut(id, obj) { await txWrite(BACKUPS, st => st.put(obj, id)); }
  async function backupGet(id)      { const st = await tx(BACKUPS, 'readonly'); return idbReq(st.get(id)); }
  async function backupDel(id)      { await txWrite(BACKUPS, st => st.delete(id)); }
  async function backupKeys()       { const st = await tx(BACKUPS, 'readonly'); return idbReq(st.getAllKeys()); }
  async function backupClear()      { await txWrite(BACKUPS, st => st.clear()); }

  // ── kv store (primary journal data — no 5 MB localStorage cap) ────────────
  const _utf8Enc = (typeof TextEncoder !== 'undefined') ? new TextEncoder() : null;
  function _strBytes(str) {
    const s = String(str || '');
    return _utf8Enc ? _utf8Enc.encode(s).byteLength : s.length * 2;
  }

  async function kvGet(key) {
    const st = await tx(KV, 'readonly');
    return idbReq(st.get(key));
  }
  async function kvPut(key, val) {
    await txWrite(KV, st => st.put(String(val), key));
  }
  async function kvPutMany(entries) {
    if (!entries || !entries.length) return;
    await txWrite(KV, st => {
      for (const [k, v] of entries) {
        if (v == null) st.delete(k);
        else st.put(String(v), k);
      }
    });
  }
  async function kvDel(key) {
    await txWrite(KV, st => st.delete(key));
  }
  async function kvClear() {
    await txWrite(KV, st => st.clear());
  }
  async function kvGetAll() {
    const st = await tx(KV, 'readonly');
    return new Promise((res, rej) => {
      const out = {};
      const req = st.openCursor();
      req.onsuccess = e => {
        const c = e.target.result;
        if (!c) return res(out);
        out[String(c.key)] = c.value;
        c.continue();
      };
      req.onerror = e => rej(e.target.error);
    });
  }
  async function kvTotalBytes() {
    const st = await tx(KV, 'readonly');
    return new Promise((res, rej) => {
      let count = 0, bytes = 0;
      const req = st.openCursor();
      req.onsuccess = e => {
        const c = e.target.result;
        if (!c) return res({ count, bytes });
        count++;
        bytes += _strBytes(c.key) + _strBytes(c.value);
        c.continue();
      };
      req.onerror = e => rej(e.target.error);
    });
  }

  // Generate a stable key from a scope string + index
  function makeKey(scope, idx) { return `${scope}_${idx}`; }

  // Migrate: extract any base64 still embedded in an images array,
  // store them in IDB, and replace with key strings.
  async function migrateArray(images, scopePrefix) {
    if (!images || !images.length) return images;
    let changed = false;
    const migrated = [];
    for (let i = 0; i < images.length; i++) {
      const val = images[i];
      if (typeof val === 'string' && val.startsWith('data:')) {
        const key = makeKey(scopePrefix, newId() + '_' + i);
        await put(key, val);
        migrated.push(key);
        changed = true;
      } else {
        migrated.push(val); // already a key
      }
    }
    return changed ? migrated : images;
  }

  // ── handles store (FileSystemDirectoryHandle for Local Folder Sync) ────────
  async function handlePut(key, val) { await txWrite(HANDLES, st => st.put(val, key)); }
  async function handleGet(key)      { const st = await tx(HANDLES, 'readonly'); return idbReq(st.get(key)); }
  async function handleDel(key)      { await txWrite(HANDLES, st => st.delete(key)); }

  return { put, get, del, has, getDataUrl, allKeys, clearImages, totalBytes,
           backupPut, backupGet, backupDel, backupKeys, backupClear,
           kvGet, kvPut, kvPutMany, kvDel, kvGetAll, kvClear, kvTotalBytes,
           handlePut, handleGet, handleDel,
           makeKey, migrateArray };
})();

// ── image compression ───────────────────────────────────────────────────────
const IMG_MAX_SIDE = 2560;        // longest side after downscaling
const IMG_SKIP_BELOW = 350 * 1024; // already small enough: store as-is
const IMG_QUALITY = 0.92;

function _loadImage(src) {
  return new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => rej(new Error('Could not read image'));
    im.src = src;
  });
}

// Downscale + re-encode a dataURL. Falls back to the original on any problem or when
// the result would not be smaller. GIF / SVG are left untouched.
async function compressDataUrl(dataUrl, maxSide, quality) {
  try {
    const m = /^data:(image\/(?:png|jpeg|webp));/i.exec(dataUrl || '');
    if (!m) return dataUrl;
    const max = maxSide || IMG_MAX_SIDE;
    const im = await _loadImage(dataUrl);
    const w = im.naturalWidth, h = im.naturalHeight;
    const scale = Math.min(1, max / Math.max(w, h));
    if (scale === 1 && dataUrl.length < IMG_SKIP_BELOW * 1.37) return dataUrl;
    const cw = Math.max(1, Math.round(w * scale)), ch = Math.max(1, Math.round(h * scale));
    const canvas = document.createElement('canvas');
    canvas.width = cw; canvas.height = ch;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(im, 0, 0, cw, ch);
    const out = canvas.toDataURL('image/webp', quality || IMG_QUALITY);
    if (!out.startsWith('data:image/webp')) return dataUrl; // browser has no webp encoder
    return out.length < dataUrl.length ? out : dataUrl;
  } catch (e) {
    console.warn('Image compression skipped:', e);
    return dataUrl;
  }
}

function _isQuotaError(e) {
  return !!e && (e.name === 'QuotaExceededError' || e.code === 22 || e.code === 1014 ||
    /quota/i.test(String(e.message || '')));
}

// Store one new image file → Local Folder (if connected) + IDB, return its key.
async function storeImage(scopePrefix, dataUrl) {
  try {
    const small = await compressDataUrl(dataUrl);
    const key = ImgStore.makeKey(scopePrefix, newId());
    let savedToFolder = false;
    if (typeof LocalFolderSync !== 'undefined' && LocalFolderSync.isConnected && LocalFolderSync.isConnected()) {
      savedToFolder = await LocalFolderSync.writeSingleImage(key, small);
    }
    try {
      await ImgStore.put(key, small);
    } catch (idbErr) {
      if (!savedToFolder) throw idbErr;
      // Browser cache is full, but image is safely stored on disk in Local Folder!
      console.warn('Browser image cache full; image saved directly to Local Folder:', key);
    }
    if (window.Persist) Persist.refreshMeter();
    return key;
  } catch (e) {
    console.error('storeImage failed', e);
    showToast(_isQuotaError(e)
      ? '❌ Browser storage is full — connect a Local Folder or export a backup to free space'
      : '❌ Could not save the image: ' + (e.message || e));
    return null;
  }
}

// Render images array (keys) into a container element
// imgClickCb(key, idx), removeCb(idx)
async function renderImageList(keys, container, imgClickCb, removeCb, addClickCb) {
  container.innerHTML = '';
  if (keys && keys.length) {
    const wrap = document.createElement('div');
    wrap.className = 'tf-images-container';
    for (let i = 0; i < keys.length; i++) {
      const key = keys[i];
      const blobUrl = await ImgStore.get(key);
      const item = document.createElement('div');
      item.className = 'tf-image-item';
      item.innerHTML = `<img alt="" ${blobUrl ? 'src="' + blobUrl + '"' : ''} style="cursor:pointer">
        <button class="tf-image-remove" aria-label="Remove image">✕</button>`;
      item.querySelector('img').onclick = () => imgClickCb && imgClickCb(key, i);
      item.querySelector('button').onclick = () => removeCb && removeCb(i);
      wrap.appendChild(item);
    }
    container.appendChild(wrap);
  }
  const addDiv = document.createElement('div');
  addDiv.className = 'tf-add-image-btn';
  addDiv.innerHTML = `<span>+ Add image</span>`;
  addDiv.onclick = (e) => {
    e.stopPropagation();
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = 'image/*';
    inp.multiple = true;
    inp.style.display = 'none';
    inp.onchange = function() {
      if (!this.files || !this.files.length) return;
      const cb = addClickCb;
      if (cb) cb(this);
    };
    document.body.appendChild(inp);
    inp.addEventListener('change', () => inp.remove(), { once: true });
    inp.addEventListener('cancel', () => inp.remove(), { once: true });
    inp.click();
  };
  container.appendChild(addDiv);
}
