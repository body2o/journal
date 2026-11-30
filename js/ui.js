// ============================================================
// MISC
// ============================================================
function showToast(msg) { const t=document.createElement('div'); t.className='toast'; t.textContent=msg; document.body.appendChild(t); setTimeout(()=>{t.style.transition='opacity 0.3s ease, transform 0.3s ease';requestAnimationFrame(()=>{t.style.opacity='0';t.style.transform='translateY(10px)';});setTimeout(()=>t.remove(),320);},2700); }

// Custom confirmation dialog — replaces native confirm()
function showConfirm({ icon: iconType = 'alert', title, message, okLabel = 'Confirm', okDanger = true } = {}) {
  return new Promise(resolve => {
    const iconEl = document.getElementById('confirm-icon');
    const iconName = (iconType === '🗑️' || iconType === 'trash') ? 'trash' : (iconType === '⚠️' || iconType === 'alert') ? 'alert' : 'alert';
    if (iconEl) {
      if (typeof icon === 'function') iconEl.innerHTML = icon(iconName, 20);
      else iconEl.textContent = iconName;
      iconEl.style.color = okDanger ? 'var(--red)' : 'var(--accent2)';
    }
    document.getElementById('confirm-title').textContent = title || '';
    document.getElementById('confirm-msg').textContent = message || '';
    const okBtn = document.getElementById('confirm-ok-btn');
    okBtn.textContent = okLabel;
    okBtn.style.background = okDanger ? 'var(--red)' : 'var(--accent)';
    okBtn.style.color = 'white';
    okBtn.style.border = 'none';
    const overlay = document.getElementById('confirm-overlay');
    overlay.classList.add('open');
    function onOverlayClick(e) { if (e.target === overlay) cleanup(false); }
    function cleanup(result) {
      overlay.classList.remove('open');
      overlay.removeEventListener('click', onOverlayClick);
      okBtn.replaceWith(okBtn.cloneNode(true)); // remove listeners
      document.getElementById('confirm-cancel-btn').replaceWith(document.getElementById('confirm-cancel-btn').cloneNode(true));
      resolve(result);
    }
    document.getElementById('confirm-ok-btn').addEventListener('click', () => cleanup(true));
    document.getElementById('confirm-cancel-btn').addEventListener('click', () => cleanup(false));
    overlay.addEventListener('click', onOverlayClick);
  });
}
function refreshAll() {
  if (currentPage === 'dashboard') { renderDashboard(); renderCalendar(); renderMonthlyTable(); renderAnalyticsWidgets(); }
  if (currentPage === 'dailylog') renderDailyLog();
  if (currentPage === 'tagfilter') renderTagFilterPage();
  if (currentPage === 'examples') renderExamplesPage();
}
async function clearAllData() {
  const typed = prompt('This deletes ALL data on this device (trades, journal, images, settings).\nA safety copy is kept for recovery. Cloud data is not touched.\n\nType DELETE to continue:');
  if (typed === null) return;
  if (typed.trim().toUpperCase() !== 'DELETE') { showToast('Nothing was deleted'); return; }
  try {
    await Persist.snapshot('before clear all');
    const url = SUPABASE_URL, key = SUPABASE_ANON_KEY;
    await ImgStore.clearImages();
    await Persist.clearData();
    // drop the auto copy (otherwise start-up recovery would bring the data straight back); the 'prev' copy stays
    for (const k of (await ImgStore.backupKeys()).map(String)) { if (k !== 'prev') await ImgStore.backupDel(k); }
    localStorage.clear();
    // keep the cloud connection so the data can be pulled back
    if (url && key) { localStorage.setItem(SB_URL_KEY, url); localStorage.setItem(SB_ANON_KEY_KEY, key); }
    await Persist.flush();
  } catch (e) { showToast('❌ ' + (e.message || e)); return; }
  location.reload();
}
document.querySelectorAll('.overlay').forEach(o => {
  if (o.id === 'confirm-overlay') return;
  o.addEventListener('click', e => {
    if (e.target !== o) return;
    if (o.id === 'trade-modal' && typeof closeModal === 'function') closeModal();
    else if (o.id === 'import-modal' && typeof closeImportModal === 'function') closeImportModal();
    else if (o.id === 'checklist-rules-modal' && typeof closeRulesEditorModal === 'function') closeRulesEditorModal();
    else o.classList.remove('open');
  });
});

// Keyboard: Enter / Space activates a focused sidebar item
document.addEventListener('keydown', e => {
  const el = e.target;
  if (el && el.classList && el.classList.contains('nav-item') && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); el.click(); }
});
