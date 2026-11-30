// ============================================================
// ============================================================
// DAILY LOG
// ============================================================
function renderDailyLog() {
  updateDateDisplay();
  renderTfTabs();
  renderDayTrades();
  loadLogData();
  renderInlineTagPicker();
  if (typeof renderInlineChecklist === 'function') renderInlineChecklist();
  if (typeof renderInlineEmotionPicker === 'function') renderInlineEmotionPicker();
}

function updateDateDisplay() {
  const d = new Date(currentLogDate + 'T12:00:00');
  const opts = { year: 'numeric', month: '2-digit', day: '2-digit' };
  const parts = d.toLocaleDateString('en-GB', opts).split('/'); document.getElementById('dailyLogDateDisplay').textContent = parts[2] + '-' + parts[1] + '-' + parts[0];
}

function navigateDay(dir, goToday = false) {
  flushPendingLogSave();
  if (goToday) { currentLogDate = localDateStr(); }
  else {
    const d = new Date(currentLogDate + 'T12:00:00');
    d.setDate(d.getDate() + dir);
    currentLogDate = localDateStr(d);
  }
  renderDailyLog();
}

function pickDailyDate() { const picker = document.getElementById('dailyDatePicker'); picker.value = currentLogDate; picker.showPicker ? picker.showPicker() : picker.click(); }
function onDatePickerChange(val) { if (val) { flushPendingLogSave(); currentLogDate = val; renderDailyLog(); } }

function goToDayLog(dateStr) {
  if (!dateStr) return;
  flushPendingLogSave();
  currentLogDate = dateStr;
  showPage('dailylog');
}


function renderTfTabs() {
  const tabsEl = document.getElementById('tfTabs');
  if (!tabsEl) return;
  const log = getCurrentLog();
  const tfData = log ? (log.timeframeData || {}) : {};
  tabsEl.innerHTML = TIMEFRAMES.map(tf => {
    const hasData = tfData[tf] && (tfData[tf].comment || (tfData[tf].images && tfData[tf].images.length > 0));
    return `<button class="tf-tab ${tf === currentTfTab ? 'active' : ''} ${hasData ? 'has-data' : ''}" onclick="switchTfTab(this,'${tf}')">${tf}</button>`;
  }).join('');
  // NOTE: do NOT call renderTfArea() here — every caller that needs both
  // calls renderTfTabs() then renderTfArea() explicitly. Calling it here
  // caused renderTfArea to run twice after every image add, making the
  // image appear duplicated in the UI.
}

function switchTfTab(btn, tf) {
  currentTfTab = tf;
  document.querySelectorAll('.tf-tab').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  renderTfArea();
}

let _renderTfAreaSeq = 0;
async function renderTfArea() {
  const seq = ++_renderTfAreaSeq;
  const log = getCurrentLog();
  const tfData = log ? (log.timeframeData || {}) : {};
  const entry = tfData[currentTfTab] || {};
  const imgArea = document.getElementById('tfImgArea');
  const commentBox = document.getElementById('tfCommentBox');
  if (commentBox) commentBox.value = entry.comment || '';
  if (!imgArea) return;
  const tf = currentTfTab;
  const images = entry.images || [];
  const imageLinks = entry.imageLinks || [];
  const dayTrades = getTrades().filter(t => t.date && t.date.slice(0,10) === currentLogDate && !t.isOpen);

  const frag = document.createDocumentFragment();
  if (images.length) {
    const wrap = document.createElement('div');
    wrap.className = 'tf-images-container';
    for (let i = 0; i < images.length; i++) {
      const key = images[i];
      const blobUrl = await ImgStore.get(key);
      if (seq !== _renderTfAreaSeq) return;
      const linkedTradeId = imageLinks[i] || null;
      const linkedTrade = linkedTradeId ? dayTrades.find(t => t.id === linkedTradeId) : null;

      const item = document.createElement('div');
      item.className = 'tf-image-item';
      item.style.position = 'relative';

      // Build link badge HTML
      let linkBadge = '';
      if (linkedTrade) {
        const col = linkedTrade.result === 'Win' ? 'var(--green)' : linkedTrade.result === 'BE' ? 'var(--text2)' : 'var(--red)';
        linkBadge = `<span style="color:${col}">&#9679;</span> ${esc(linkedTrade.symbol)} ${linkedTrade.direction === 'Long' ? '▲' : '▼'} ${num(linkedTrade.resultPct) >= 0 ? '+' : ''}${num(linkedTrade.resultPct).toFixed(2)}%`;
      }

      item.innerHTML = `<img src="${blobUrl || ''}" style="cursor:pointer">
        <button class="tf-image-remove" title="Remove image">✕</button>
        <div class="tf-img-link-bar">
          <button type="button" class="tf-img-link-btn" title="Link to a trade" onclick="showTfTradePicker(this,${jsAttr(tf)},${i})">
            ${linkedTrade ? `<span class="tf-img-linked-label">${linkBadge}</span>` : `${typeof icon === 'function' ? icon('link', 12) : ''} Link trade`}
          </button>
        </div>`;
      item.querySelector('img').onclick = () => openTfLightbox(tf, i);
      item.querySelector('.tf-image-remove').onclick = () => removeTfImg(tf, i);
      wrap.appendChild(item);
    }
    frag.appendChild(wrap);
  }

  // Add image button
  const addDiv = document.createElement('div');
  addDiv.className = 'tf-add-image-btn';
  addDiv.innerHTML = '<span>+ Add image</span>';
  addDiv.onclick = (e) => {
    e.stopPropagation();
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = 'image/*'; inp.multiple = true; inp.style.display = 'none';
    inp.onchange = function() { if (this.files && this.files.length) handleTfFile(this, tf); };
    document.body.appendChild(inp);
    inp.addEventListener('change', () => inp.remove(), { once: true });
    inp.addEventListener('cancel', () => inp.remove(), { once: true });
    inp.click();
  };
  frag.appendChild(addDiv);

  if (seq !== _renderTfAreaSeq) return;
  imgArea.innerHTML = '';
  imgArea.appendChild(frag);
}

async function handleTfFile(input, tf) {
  const files = Array.from(input.files || []).filter(f => f.type.startsWith('image/'));
  if (!files.length) return;
  input.value = '';
  input.onchange = null;
  const targetDate = currentLogDate;
  const targetAccountId = currentAccountId;
  const targetKey = targetDate + '_' + targetAccountId;
  let stored = 0;
  for (const file of files) {
    await new Promise(resolve => {
      const reader = new FileReader();
      reader.onerror = () => resolve();
      reader.onload = async e => {
        const log = dailyLogs[targetKey] || { id: targetKey, accountId: targetAccountId, date: targetDate, generalNotes: '', timeframeData: {} };
        const scope = `log_${log.id}_${tf}`;
        const key = await storeImage(scope, e.target.result);
        if (key) {
          dailyLogs[targetKey] = log;
          if (!log.timeframeData) log.timeframeData = {};
          if (!log.timeframeData[tf]) log.timeframeData[tf] = {};
          if (!log.timeframeData[tf].images) log.timeframeData[tf].images = [];
          log.timeframeData[tf].images.push(key);
          saveDailyLogsLocal();
          stored++;
        }
        resolve();
      };
      reader.readAsDataURL(file);
    });
  }
  if (!stored) return;
  if (currentLogDate === targetDate && currentAccountId === targetAccountId) {
    renderTfTabs();
    renderTfArea();
  }
  const log = dailyLogs[targetKey];
  if (log) autoSyncLog(log);
  showToast(`📸 ${stored > 1 ? stored + ' charts' : tf + ' chart'} uploaded`);
}

async function removeTfImg(tf, index) {
  const log = getCurrentLog();
  if (!log || !log.timeframeData || !log.timeframeData[tf] || !log.timeframeData[tf].images) return;
  const key = log.timeframeData[tf].images[index];
  log.timeframeData[tf].images.splice(index, 1);
  // Keep imageLinks in sync
  if (log.timeframeData[tf].imageLinks) {
    log.timeframeData[tf].imageLinks.splice(index, 1);
  }
  if (log.timeframeData[tf].images.length === 0) delete log.timeframeData[tf].images;
  await ImgStore.del(key);
  saveDailyLogsLocal();
  renderTfTabs();
  renderTfArea();
  await autoSyncLog(log);            // cloud row no longer references the image …
  await deleteImagesFromCloud([key]); // … so the image can go too
}

function saveTfComment() {
  const val = document.getElementById('tfCommentBox')?.value || '';
  ensureLogExists();
  const log = dailyLogs[getLogKey(currentLogDate)];
  if (!log.timeframeData) log.timeframeData = {};
  if (!log.timeframeData[currentTfTab]) log.timeframeData[currentTfTab] = {};
  log.timeframeData[currentTfTab].comment = val;
  scheduleSaveLog();
}

// ── TF ↔ Trade Linking (per-image) ──────────────────────────────
// Data model: entry.imageLinks = [tradeId|null, tradeId|null, ...]
// One slot per image, parallel to entry.images[].


function showTfTradePicker(btn, tf, imgIdx) {
  document.querySelectorAll('.tf-trade-picker').forEach(el => el.remove());
  const log = getCurrentLog();
  const entry = (log && log.timeframeData && log.timeframeData[tf]) || {};
  const imageLinks = entry.imageLinks || [];
  const currentLink = imageLinks[imgIdx] || null;
  const dayTrades = getTrades().filter(t => t.date && t.date.slice(0,10) === currentLogDate && !t.isOpen);
  if (!dayTrades.length) { showToast('No trades on this day to link'); return; }

  const picker = document.createElement('div');
  picker.className = 'tf-trade-picker';
  const rect = btn.getBoundingClientRect();
  picker.style.position = 'fixed';
  picker.style.top = (rect.bottom + 4) + 'px';
  picker.style.left = Math.min(rect.left, window.innerWidth - 240) + 'px';

  // Option to clear
  let html = '';
  if (currentLink) {
    html += '<div class="tf-trade-picker-item" style="color:var(--red);border-bottom:1px solid var(--border);margin-bottom:4px;" data-action="clear">✕ Remove link</div>';
  }
  html += dayTrades.map((t, ti) => {
    const isLinked = t.id === currentLink;
    const col = t.result === 'Win' ? 'var(--green)' : t.result === 'BE' ? 'var(--text2)' : 'var(--red)';
    return '<div class="tf-trade-picker-item ' + (isLinked ? 'already-linked' : '') + '" data-tradeidx="' + ti + '">'
      + '<span style="color:' + col + ';font-size:10px">&#9679;</span>'
      + '<span style="font-family:\'JetBrains Mono\',monospace;font-weight:800;color:var(--accent2)">' + esc(t.symbol) + '</span>'
      + '<span style="color:var(--text2)">' + (t.direction === 'Long' ? '&#9650;' : '&#9660;') + ' ' + (num(t.resultPct) >= 0 ? '+' : '') + num(t.resultPct).toFixed(2) + '%</span>'
      + (isLinked ? '<span style="color:var(--accent);font-size:11px;margin-left:auto">&#10003; linked</span>' : '')
      + '</div>';
  }).join('');
  picker.innerHTML = html;

  // Attach click handlers via JS (avoids all quote-escaping issues)
  const clearEl = picker.querySelector('[data-action="clear"]');
  if (clearEl) clearEl.addEventListener('click', () => linkTfImgTrade(tf, imgIdx, null));
  picker.querySelectorAll('[data-tradeidx]').forEach(el => {
    const ti = parseInt(el.dataset.tradeidx);
    const t = dayTrades[ti];
    if (t && t.id !== currentLink) el.addEventListener('click', () => linkTfImgTrade(tf, imgIdx, t.id));
  });

  document.body.appendChild(picker);

  setTimeout(() => {
    document.addEventListener('click', function cp(e) {
      if (!picker.contains(e.target) && e.target !== btn) { picker.remove(); document.removeEventListener('click', cp); }
    });
  }, 0);
}

function linkTfImgTrade(tf, imgIdx, tradeId) {
  document.querySelectorAll('.tf-trade-picker').forEach(el => el.remove());
  ensureLogExists();
  const log = dailyLogs[getLogKey(currentLogDate)];
  if (!log.timeframeData) log.timeframeData = {};
  if (!log.timeframeData[tf]) log.timeframeData[tf] = {};
  const entry = log.timeframeData[tf];
  const len = (entry.images || []).length;
  if (!entry.imageLinks) entry.imageLinks = Array(len).fill(null);
  // Ensure array is long enough
  while (entry.imageLinks.length < len) entry.imageLinks.push(null);
  entry.imageLinks[imgIdx] = tradeId || null;
  saveDailyLogsLocal();
  scheduleSaveLog();
  renderTfArea();
}

function ensureLogExists() {
  const key = getLogKey(currentLogDate);
  if (!dailyLogs[key]) {
    dailyLogs[key] = { id: currentLogDate + '_' + currentAccountId, accountId: currentAccountId, date: currentLogDate, generalNotes: '', timeframeData: {} };
  }
}

function loadLogData() {
  const log = getCurrentLog();
  const notesEl = document.getElementById('dayGeneralNotes');
  if (notesEl) notesEl.value = log ? (log.generalNotes || '') : '';
  renderTfArea();
  updateDayStats();
}

function scheduleSaveLog() {
  const statusEl = document.getElementById('logSaveStatus');
  if (statusEl) statusEl.textContent = '✏️ Unsaved changes...';
  clearTimeout(logSaveTimer);
  logSaveTimer = setTimeout(saveDailyLog, 2000);
}

// Flush pending debounced notes before changing day, strategy, or refreshing UI.
function flushPendingLogSave() {
  if (!logSaveTimer) return;
  clearTimeout(logSaveTimer);
  logSaveTimer = null;
  ensureLogExists();
  const log = dailyLogs[getLogKey(currentLogDate)];
  const notesEl = document.getElementById('dayGeneralNotes');
  if (notesEl) log.generalNotes = notesEl.value || '';
  saveDailyLogsLocal();
  const statusEl = document.getElementById('logSaveStatus');
  if (statusEl) statusEl.textContent = '';
  autoSyncLog(log);
}

async function saveDailyLog() {
  clearTimeout(logSaveTimer);
  logSaveTimer = null;
  ensureLogExists();
  const log = dailyLogs[getLogKey(currentLogDate)];
  log.generalNotes = document.getElementById('dayGeneralNotes')?.value || '';
  // merge existing TF comments (already saved per keystroke)
  saveDailyLogsLocal();
  const statusEl = document.getElementById('logSaveStatus');
  if (statusEl) statusEl.textContent = '✅ Saved';
  setTimeout(() => { const el = document.getElementById('logSaveStatus'); if (el && el.textContent === '✅ Saved') el.textContent = ''; }, 2500);
  await autoSyncLog(log);
  renderTfTabs();
  if (currentPage === 'dashboard') renderCalendar();
}



async function deleteCurrentLog() {
  clearTimeout(logSaveTimer);
  logSaveTimer = null;
  const statusEl = document.getElementById('logSaveStatus');
  if (statusEl) statusEl.textContent = '';
  const logKey = getLogKey(currentLogDate);
  const log = dailyLogs[logKey];
  const ac = getCurrentAccount();
  const dayTrades = (ac && ac.trades ? ac.trades : []).filter(t => t.date && t.date.slice(0,10) === currentLogDate);
  if (!log && !dayTrades.length) { showToast('⚠️ Nothing to delete for this day'); return; }
  const tradeNote = dayTrades.length ? ' and ' + dayTrades.length + ' trade' + (dayTrades.length !== 1 ? 's' : '') : '';
  const confirmed = await showConfirm({
    icon: '🗑️',
    title: 'Delete Day?',
    message: 'This will permanently delete the journal entry' + tradeNote + ' for ' + currentLogDate + '. This cannot be undone.',
    okLabel: 'Delete All',
    okDanger: true
  });
  if (!confirmed) return;

  const cloudImageKeys = [];

  // Delete trades for the day
  for (const trade of dayTrades) {
    const keys = collectImageKeys(trade.charts);
    for (const key of keys) { await ImgStore.del(key); }
    cloudImageKeys.push(...keys);
    await autoDelete('trades', trade.id);
  }
  if (ac) ac.trades = (ac.trades || []).filter(t => !(t.date && t.date.slice(0,10) === currentLogDate));
  saveAccounts();

  // Delete journal entry
  if (log) {
    const keys = collectImageKeys(log.timeframeData);
    for (const key of keys) { await ImgStore.del(key); }
    cloudImageKeys.push(...keys);
    const logId = log.id;
    delete dailyLogs[logKey];
    saveDailyLogsLocal();
    await deleteLogFromCloud(logId, cloudImageKeys);
  } else {
    await deleteImagesFromCloud(cloudImageKeys);
  }

  refreshAll();
  renderDailyLog();
  showToast('🗑️ Day deleted' + (dayTrades.length ? ' (' + dayTrades.length + ' trade' + (dayTrades.length !== 1 ? 's' : '') + ')' : ''));
}

// ── Image sync helpers ──────────────────────────────────────────────────────
// Images are uploaded to the cloud table `chart_images` (add/update only).
// The trade / log JSON keeps only the keys. Legacy base64 inside old cloud rows
// is converted to a local key on pull and re-uploaded properly on the next push.
async function serializeImagesInTfData(tfData) {
  if (!tfData) return {};
  const out = {};
  for (const [tf, entry] of Object.entries(tfData)) out[tf] = { ...entry };
  await uploadImagesToCloud(collectImageKeys(tfData));
  return out;
}

async function deserializeImagesInTfData(tfData, scopePrefix) {
  if (!tfData) return {};
  const out = {};
  for (const [tf, entry] of Object.entries(tfData)) {
    out[tf] = { ...entry };
    if (entry.images && entry.images.length) {
      out[tf].images = await Promise.all(entry.images.map(async (val, i) => {
        if (typeof val === 'string' && val.startsWith('data:')) {
          const key = ImgStore.makeKey(`${scopePrefix}_${tf}`, 'L' + i); // stable key, no duplicates on re-pull
          if (!(await ImgStore.has(key))) await ImgStore.put(key, val);
          return key;
        }
        return val;
      }));
    }
  }
  return out;
}

async function serializeImagesInCharts(charts) {
  if (!charts) return {};
  const out = {};
  for (const [tf, chart] of Object.entries(charts)) out[tf] = { ...chart };
  await uploadImagesToCloud(collectImageKeys(charts));
  return out;
}

async function deserializeImagesInCharts(charts, scopePrefix) {
  if (!charts) return {};
  const out = {};
  for (const [tf, chart] of Object.entries(charts)) {
    out[tf] = { ...chart };
    if (chart.images && chart.images.length) {
      out[tf].images = await Promise.all(chart.images.map(async (val, i) => {
        if (typeof val === 'string' && val.startsWith('data:')) {
          const key = ImgStore.makeKey(`${scopePrefix}_${tf}`, 'L' + i);
          if (!(await ImgStore.has(key))) await ImgStore.put(key, val);
          return key;
        }
        return val;
      }));
    }
  }
  return out;
}
