// ============================================================
// CORE DATA
// ============================================================
function safeClass(id, method, ...args) { const el = document.getElementById(id); if (el) el.classList[method](...args); }

const TIMEFRAMES = ['Weekly','Daily','4H','1H','30M','15M','5M'];
let accounts = [];
let currentAccountId = 'default';
let dailyLogs = {}; // key: date_accountId
let calendarDayColors = {};
let selectedDir = 'Long';
let editingId = null;
let calDate = new Date();
let pendingCharts = {};
let currentChartTab = 'Weekly';

let currentPage = 'dashboard';

// Daily Log state
let currentLogDate = localDateStr();
let currentTfTab = 'Weekly';
let logSaveTimer = null;
let lastClickedDate = null;

// Load & normalize core data from Persist (IndexedDB cache).
// During synchronous script parse (before Persist.init completes), do NOT persist
// a fallback empty default strategy back to storage, otherwise it would overwrite
// existing IndexedDB data before hydration finishes.
function _loadCoreDataFromPersist(allowPersistDefaults) {
  accounts = safeJsonParse('tp_accounts', []);
  if (!Array.isArray(accounts)) accounts = [];
  currentAccountId = (typeof Persist !== 'undefined' && Persist.get ? Persist.get('tp_current_strategy_id') : null) || 'default';
  dailyLogs = safeJsonParse('tp_daily_logs', {});
  if (!dailyLogs || typeof dailyLogs !== 'object' || Array.isArray(dailyLogs)) dailyLogs = {};
  calendarDayColors = safeJsonParse('tp_calendar_day_colors', {});
  if (!calendarDayColors || typeof calendarDayColors !== 'object') calendarDayColors = {};

  // Phase 1 (sync): legacy shape fixes — img → images array, dataUrl → images array
  Object.values(dailyLogs).forEach(log => {
    if (log.timeframeData) {
      Object.keys(log.timeframeData).forEach(tf => {
        const entry = log.timeframeData[tf];
        if (entry.img && !entry.images) { entry.images = [entry.img]; delete entry.img; }
      });
    }
  });

  if (!accounts.length) {
    accounts = [{ id: 'default', name: 'Primary Strategy', color: '#4f8cff', trades: [] }];
    if (allowPersistDefaults && !window.__storageWasEmpty) saveAccounts();
  }
  if (accounts.length === 1 && accounts[0].id === 'default' && accounts[0].name === 'Main Account') {
    accounts[0].name = 'Primary Strategy';
    if (allowPersistDefaults) saveAccounts();
  }
  if (!accounts.some(a => a.id === currentAccountId)) currentAccountId = accounts[0].id;
  accounts.forEach(ac => {
    (ac.trades || []).forEach(t => {
      if (t.charts) {
        Object.keys(t.charts).forEach(tf => {
          const chart = t.charts[tf];
          if (chart.dataUrl && !chart.images) { chart.images = [chart.dataUrl]; delete chart.dataUrl; }
        });
      }
    });
  });
}

// Initial synchronous seed (from pre-seeded legacy cache or temporary default)
_loadCoreDataFromPersist(false);

let _base64Migrated = false;
async function migrateBase64ToIDB() {
  if (_base64Migrated) return;
  _base64Migrated = true;
  try {
    let dirty = false;

    // Daily logs
    for (const log of Object.values(dailyLogs)) {
      if (!log.timeframeData) continue;
      for (const [tf, entry] of Object.entries(log.timeframeData)) {
        if (!entry.images) continue;
        const migrated = await ImgStore.migrateArray(entry.images, `log_${log.id}_${tf}`);
        if (migrated !== entry.images) { entry.images = migrated; dirty = true; }
      }
    }
    if (dirty) { saveDailyLogsLocal(); dirty = false; }

    // Trade charts
    for (const ac of accounts) {
      for (const t of (ac.trades || [])) {
        if (!t.charts) continue;
        for (const [tf, chart] of Object.entries(t.charts)) {
          if (!chart.images) continue;
          const migrated = await ImgStore.migrateArray(chart.images, `trade_${t.id}_${tf}`);
          if (migrated !== chart.images) { chart.images = migrated; dirty = true; }
        }
      }
    }
    if (dirty) { saveAccounts(); }
  } catch (e) { console.error('Image migration failed (data untouched):', e); }
}

// Called by Persist.init() right after IndexedDB 'kv' hydrates on startup
function reloadDataFromStorage() {
  _loadCoreDataFromPersist(true);
  if (typeof renderStrategySwitcher === 'function') renderStrategySwitcher();
  if (typeof refreshAll === 'function') refreshAll();
  if (typeof renderBackupCard === 'function' && currentPage === 'settings') renderBackupCard();
  if (typeof Persist !== 'undefined' && Persist.refreshMeter) Persist.refreshMeter();
  migrateBase64ToIDB();
}

function getCurrentAccount() { return accounts.find(a => a.id === currentAccountId) || accounts[0]; }
function getTrades() { return getCurrentAccount().trades || []; }
function saveAccounts() { Persist.set('tp_accounts', JSON.stringify(accounts)); Persist.touch(); }
function saveDailyLogsLocal() { Persist.set('tp_daily_logs', JSON.stringify(dailyLogs)); Persist.touch(); }
function saveCalendarDayColors() { Persist.set('tp_calendar_day_colors', JSON.stringify(calendarDayColors)); Persist.touch(); }
function getCalendarDayColor(date) { return calendarDayColors[currentAccountId]?.[date] || ''; }

function setCalendarDayColor(date, color) {
  if (!calendarDayColors[currentAccountId]) calendarDayColors[currentAccountId] = {};
  calendarDayColors[currentAccountId][date] = color;
  saveCalendarDayColors();
  renderCalendar();
  autoSync('calendar_day_colors', { id: currentAccountId + '_' + date, account_id: currentAccountId, date, color });
  const modal = document.getElementById('day-trades-modal');
  if (modal && modal.classList.contains('open') && lastClickedDate === date) {
    const [year, month, day] = date.split('-').map(Number);
    showDayTrades(year, month - 1, day, date);
  }
}

function clearCalendarDayColor(date) {
  if (!calendarDayColors[currentAccountId]) return;
  delete calendarDayColors[currentAccountId][date];
  if (!Object.keys(calendarDayColors[currentAccountId]).length) delete calendarDayColors[currentAccountId];
  saveCalendarDayColors();
  renderCalendar();
  autoDelete('calendar_day_colors', currentAccountId + '_' + date);
  const [year, month, day] = date.split('-').map(Number);
  showDayTrades(year, month - 1, day, date);
}

function getStrategyStats(strategy) {
  const trades = strategy.trades || [];
  return { count: trades.length, pnl: Stats.sumPct(trades), winRate: Stats.winRate(trades) };
}

function renderStrategySwitcher() {
  const select = document.getElementById('strategy-switcher');
  if (!select) return;
  select.innerHTML = accounts.map(strategy => `<option value="${esc(strategy.id)}">${esc(strategy.name)}</option>`).join('');
  select.value = currentAccountId;
  if (typeof StrategyExport !== 'undefined' && StrategyExport.populateSelector) StrategyExport.populateSelector();
}

function switchStrategy(id) {
  if (!accounts.some(strategy => strategy.id === id)) return;
  if (typeof flushPendingLogSave === 'function') flushPendingLogSave();
  currentAccountId = id;
  Persist.set('tp_current_strategy_id', id);
  currentLogDate = localDateStr();
  if (typeof resetInlineDisciplineState === 'function') resetInlineDisciplineState();
  renderStrategySwitcher();
  refreshAll();
  showToast(`Switched to ${getCurrentAccount().name}`);
}

function openStrategyManager() {
  renderStrategyManager();
  safeClass('strategy-manager-modal', 'add', 'open');
}

function closeStrategyManager() { safeClass('strategy-manager-modal', 'remove', 'open'); }

function renderStrategyManager() {
  const list = document.getElementById('strategy-profile-list');
  if (!list) return;
  list.innerHTML = accounts.map(strategy => {
    const stats = getStrategyStats(strategy);
    const isCurrent = strategy.id === currentAccountId;
    const color = safeColor(strategy.color);
    const id = jsAttr(strategy.id);
    return `<div style="border:1px solid ${isCurrent ? color : 'var(--border)'};border-radius:10px;padding:12px;background:var(--surface2);">
      <div style="display:flex;align-items:center;gap:8px;">
        <input type="color" value="${color}" onchange="updateStrategyColor(${id},this.value)" title="Profile color" style="width:28px;height:28px;padding:1px;cursor:pointer;">
        <input class="jnl-input" value="${esc(strategy.name)}" onchange="renameStrategy(${id},this.value)" style="padding:6px 8px;font-size:13px;font-weight:700;">
        ${isCurrent ? '<span style="font-size:10px;color:var(--accent2);font-weight:800;white-space:nowrap;">ACTIVE</span>' : `<button class="btn btn-ghost btn-sm" onclick="switchStrategy(${id});closeStrategyManager()">Use</button>`}
        ${accounts.length > 1 ? `<button class="action-btn danger" onclick="deleteStrategy(${id})" title="Delete strategy">✕</button>` : ''}
      </div>
      <div style="display:flex;gap:14px;margin:10px 0 0 36px;font-size:11px;color:var(--text2);font-family:'JetBrains Mono',monospace;">
        <span>${stats.count} trades</span><span style="color:${stats.pnl > 0 ? 'var(--green)' : stats.pnl < 0 ? 'var(--red)' : 'var(--text2)'}">${stats.pnl > 0 ? '+' : ''}${stats.pnl.toFixed(2)}%</span><span>${stats.winRate}% WR</span>
      </div>
    </div>`;
  }).join('');
}

function renameStrategy(id, name) {
  const strategy = accounts.find(item => item.id === id);
  const cleanName = name.trim();
  if (!strategy || !cleanName) { renderStrategyManager(); return; }
  strategy.name = cleanName;
  saveAccounts(); renderStrategySwitcher(); renderStrategyManager();
  autoSync('accounts', { id: strategy.id, name: strategy.name, color: strategy.color || '#4f8cff' });
}

function updateStrategyColor(id, color) {
  const strategy = accounts.find(item => item.id === id);
  if (!strategy) return;
  strategy.color = color;
  saveAccounts(); renderStrategyManager();
  autoSync('accounts', { id: strategy.id, name: strategy.name, color });
}

function createStrategy() {
  const input = document.getElementById('new-strategy-name');
  const name = input.value.trim();
  if (!name) { input.focus(); return; }
  const color = document.getElementById('new-strategy-color').value;
  const strategy = { id: newId('strategy'), name, color: safeColor(color), trades: [] };
  accounts.push(strategy);
  saveAccounts();
  input.value = '';
  renderStrategySwitcher(); renderStrategyManager();
  autoSync('accounts', { id: strategy.id, name, color });
  showToast(`Created ${name}`);
}

async function deleteStrategy(id) {
  const strategy = accounts.find(item => item.id === id);
  if (!strategy || accounts.length === 1) return;
  const ok = await showConfirm({ icon: '🗑️', title: 'Delete strategy?', message: `Delete "${strategy.name}" with all its trades and journal logs${supabaseClient ? ' (also from the cloud)' : ''}? This cannot be undone.`, okLabel: 'Delete', okDanger: true });
  if (!ok) return;
  const imageKeys = collectAccountImageKeys(id); // collect BEFORE removing the data
  accounts = accounts.filter(item => item.id !== id);
  Object.keys(dailyLogs).forEach(key => { if (dailyLogs[key].accountId === id) delete dailyLogs[key]; });
  delete calendarDayColors[id];
  if (currentAccountId === id) currentAccountId = accounts[0].id;
  Persist.set('tp_current_strategy_id', currentAccountId);
  saveAccounts(); saveDailyLogsLocal(); saveCalendarDayColors(); renderStrategySwitcher(); renderStrategyManager(); refreshAll();
  for (const k of imageKeys) { try { await ImgStore.del(k); } catch (e) {} }
  await deleteAccountFromCloud(id, imageKeys);
}

function getLogKey(date) { return date + '_' + currentAccountId; }
function getCurrentLog() { return dailyLogs[getLogKey(currentLogDate)] || null; }
