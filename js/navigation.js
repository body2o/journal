// ============================================================
// NAVIGATION
// ============================================================
function showPage(id) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  const el = document.getElementById('page-' + id); 
  if (el) {
    // Force reflow so animation restarts fresh each time
    el.style.animation = 'none';
    void el.offsetHeight;
    el.style.animation = '';
    el.classList.add('active');
  }
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  const ni = document.getElementById('nav-' + id); if (ni) ni.classList.add('active');
  currentPage = id;

  const titles = { dashboard: ['Dashboard','Performance overview'], dailylog: ['Journal','Daily review & trade execution'], settings: ['Settings','Sync, backups & preferences'], tagfilter: ['Tag Filter','Win rate & setups by tag'], examples: ['Examples','Trade chart gallery'] };
  const t = titles[id] || [id,''];
  document.getElementById('page-title').innerHTML = `${t[0]} <span>${t[1]}</span>`;

  if (id === 'dashboard') {
    renderDashboard(); renderCalendar(); renderMonthlyTable(); renderAnalyticsWidgets();

  }
  if (id === 'dailylog') { renderDailyLog(); }
  if (id === 'tagfilter') { renderTagFilterPage(); }
  if (id === 'settings') { loadSettingsPage(); }
  if (id === 'examples') { renderExamplesPage(); }
}

function loadSettingsPage() {
  if (document.getElementById('sb-url')) document.getElementById('sb-url').value = SUPABASE_URL;
  if (document.getElementById('sb-key')) document.getElementById('sb-key').value = SUPABASE_ANON_KEY;
  const beEl = document.getElementById('be-threshold'); if (beEl) beEl.value = getBeThreshold();
  if (typeof renderBackupCard === 'function') renderBackupCard();
  if (typeof GoogleDriveSync !== 'undefined' && GoogleDriveSync.renderCard) GoogleDriveSync.renderCard();
  if (typeof LocalFolderSync !== 'undefined' && LocalFolderSync.renderCard) LocalFolderSync.renderCard();
  if (document.getElementById('sb-status')) {
    document.getElementById('sb-status').textContent = (SUPABASE_URL && SUPABASE_ANON_KEY)
      ? 'Connected using your saved keys on this device.'
      : 'No keys saved yet. Enter your Supabase URL and Anon Key, then click Save & Connect.';
  }
}


// ============================================================
// RESULT CALCULATION — |result| below the threshold = Breakeven
// The threshold is a setting (Settings page); default 0.1 %.
// ============================================================
const BE_THRESHOLD_KEY = 'tp_be_threshold';
function getBeThreshold() {
  const v = parseFloat(localStorage.getItem(BE_THRESHOLD_KEY));
  return isNaN(v) || v < 0 ? 0.1 : v;
}
function calcResult(pct) { return Stats.classifyResult(pct, getBeThreshold()); }

function saveBeThreshold() {
  const el = document.getElementById('be-threshold');
  const v = parseFloat(el ? el.value : '');
  if (isNaN(v) || v < 0 || v > 100) { showToast('Enter a number between 0 and 100'); return; }
  Persist.set(BE_THRESHOLD_KEY, String(v)); Persist.touch();
  showToast(`Breakeven threshold set to ${v}%`);
}

// Re-classify every existing trade with the current threshold, then push the changes.
async function recalcAllResults() {
  const th = getBeThreshold();
  const changed = [];
  accounts.forEach(ac => (ac.trades || []).forEach(t => {
    const r = calcResult(t.resultPct || 0);
    if (r !== t.result) { t.result = r; changed.push({ t, accountId: ac.id }); }
  }));
  if (!changed.length) { showToast('Nothing to update — all results already match'); return; }
  saveAccounts(); refreshAll();
  showToast(`${changed.length} trade(s) re-classified (threshold ${th}%)`);
  if (supabaseClient) {
    try {
      setSyncStatus('syncing', 'Saving...');
      const rows = [];
      for (const { t, accountId } of changed) rows.push(tradeToRow(t, accountId, await serializeImagesInCharts(t.charts)));
      await upsertChunks('trades', rows, 100);
      markSynced('trades', rows.map(r => r.id));
      setSyncStatus('connected', 'Saved ✓', 2000);
    } catch (e) {
      setSyncStatus('error', 'Sync error');
      console.error('Re-classify sync error:', e);
    }
  }
}
