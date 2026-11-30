// ============================================================
// BANNER / BACKGROUND
// ============================================================
function toggleBgPanel() {
  const panel = document.getElementById('bgPanel');
  if (!panel) return;
  const isOpen = panel.classList.toggle('open');
  document.getElementById('themePanel')?.classList.remove('open');
}

function applyBannerHeight(val) {
  const banner = document.getElementById('appBanner');
  if (banner) banner.style.height = val + 'px';
  const valEl = document.getElementById('bannerHeightVal');
  if (valEl) valEl.textContent = val + 'px';
  const saved = getSavedBg();
  saved.height = val;
  Persist.set('tp_bg', JSON.stringify(saved));
}

const BANNER_KEY = 'app_banner_image';
function getSavedBg() {
  const v = safeJsonParse('tp_bg', {});
  return (v && typeof v === 'object') ? v : {};
}

function loadSavedBg() {
  const saved = getSavedBg();
  if (saved.gradient) {
    _applyGradient(saved.gradient);
  } else if (saved.imageKey) {
    ImgStore.get(saved.imageKey).then(url => { if (url) _applyImage(url); }).catch(() => {});
  } else if (saved.image) {
    // legacy: a base64 image kept in localStorage — move it to IndexedDB (frees a lot of quota)
    _applyImage(saved.image);
    compressDataUrl(saved.image, 2400, 0.88).then(async small => {
      await ImgStore.put(BANNER_KEY, small);
      const s = getSavedBg(); delete s.image; s.imageKey = BANNER_KEY;
      Persist.set('tp_bg', JSON.stringify(s));
    }).catch(e => console.warn('banner migration failed', e));
  }
  if (saved.height) {
    const banner = document.getElementById('appBanner');
    if (banner) banner.style.height = saved.height + 'px';
    const slider = document.getElementById('bannerHeight');
    const valEl = document.getElementById('bannerHeightVal');
    if (slider) slider.value = saved.height;
    if (valEl) valEl.textContent = saved.height + 'px';
  }
}

function _applyGradient(gradientStr) {
  const banner = document.getElementById('appBanner');
  const canvas = document.getElementById('bannerGradient');
  const img = document.getElementById('bannerImg');
  const main = document.querySelector('.main');
  if (!banner || !canvas) return;
  banner.classList.add('has-bg');
  if (main) main.classList.add('banner-active');
  if (img) img.style.display = 'none';
  canvas.style.display = 'block';
  canvas.width = banner.offsetWidth || 1200;
  canvas.height = banner.offsetHeight || 200;
  const ctx = canvas.getContext('2d');
  if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
  // Render via CSS background so multi-stop presets show their actual colors
  canvas.style.background = `linear-gradient(${gradientStr})`;
}

function _applyImage(dataUrl) {
  const banner = document.getElementById('appBanner');
  const img = document.getElementById('bannerImg');
  const canvas = document.getElementById('bannerGradient');
  const main = document.querySelector('.main');
  if (!banner || !img) return;
  banner.classList.add('has-bg');
  if (main) main.classList.add('banner-active');
  if (canvas) canvas.style.display = 'none';
  img.src = dataUrl;
  img.style.display = 'block';
}

function applyBgGradient(gradientStr) {
  _applyGradient(gradientStr);
  const saved = getSavedBg();
  saved.gradient = gradientStr;
  delete saved.image; delete saved.imageKey;
  Persist.set('tp_bg', JSON.stringify(saved));
  showToast('🎨 Gradient applied');
}

function handleBgUpload(input) {
  const file = input.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async e => {
    try {
      const dataUrl = await compressDataUrl(e.target.result, 2400, 0.88);
      await ImgStore.put(BANNER_KEY, dataUrl);
      _applyImage(dataUrl);
      const saved = getSavedBg();
      delete saved.image; delete saved.gradient;
      saved.imageKey = BANNER_KEY;
      Persist.set('tp_bg', JSON.stringify(saved));
      showToast('🖼️ Banner image set');
    } catch (err) { showToast('❌ Could not save the banner image'); }
  };
  reader.readAsDataURL(file);
  input.value = '';
}

function removeBg() {
  const banner = document.getElementById('appBanner');
  const img = document.getElementById('bannerImg');
  const canvas = document.getElementById('bannerGradient');
  const main = document.querySelector('.main');
  if (banner) { banner.classList.remove('has-bg'); banner.style.height = '200px'; }
  const slider = document.getElementById('bannerHeight');
  const valEl = document.getElementById('bannerHeightVal');
  if (slider) slider.value = 200;
  if (valEl) valEl.textContent = '200px';
  if (main) main.classList.remove('banner-active');
  if (img) { img.src = ''; img.style.display = 'none'; }
  if (canvas) { canvas.style.display = 'none'; canvas.style.background = ''; }
  localStorage.removeItem('tp_bg');
  ImgStore.del(BANNER_KEY).catch(() => {});
  showToast('✕ Banner removed');
}
