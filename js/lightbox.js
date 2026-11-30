// ============================================================
// LIGHTBOX
// ============================================================
let lbZoomed = false; let lbScale = 1; let lbTransX = 0; let lbTransY = 0; let lbDragging = false; let lbDragStartX = 0; let lbDragStartY = 0;
let currentLightboxImages = []; let currentLightboxIndex = 0;
function updateLightboxTransform() { const img = document.getElementById('lightbox-img'); const wrap = document.getElementById('lightboxImgWrap'); if (!img||!wrap) return; img.style.transform = `scale(${lbScale}) translate(${lbTransX/lbScale}px,${lbTransY/lbScale}px)`; lbZoomed = lbScale > 1; wrap.classList.toggle('zoomed', lbZoomed); wrap.classList.remove('dragging'); const btn = document.getElementById('lb-zoom-btn'); if (btn) btn.textContent = lbZoomed ? '🔍 Reset' : '🔍 Zoom'; }
function resetLbTransform() { lbScale = 1; lbTransX = 0; lbTransY = 0; lbZoomed = false; updateLightboxTransform(); }
async function openChartLightbox(tradeId, startTf) {
  const trade = getTrades().find(t => t.id === tradeId); if (!trade || !trade.charts) return;
  const chartData = trade.charts[startTf];
  if (!chartData || !chartData.images || chartData.images.length === 0) return;
  const resolved = [];
  for (const key of chartData.images) {
    const blobUrl = await ImgStore.get(key);
    resolved.push({ dataUrl: blobUrl || key, tf: startTf, comment: chartData.comment || '' });
  }
  currentLightboxImages = resolved;
  currentLightboxIndex = 0;
  resetLbTransform(); updateLightbox(); safeClass('lightbox','add','open');
}
function closeLightbox() { safeClass('lightbox','remove','open'); currentLightboxImages = []; resetLbTransform(); }
function updateLightbox() {
  const item = currentLightboxImages[currentLightboxIndex]; if (!item) return;
  document.getElementById('lightbox-img').src = item.dataUrl;
  // Show symbol + TF if coming from examples, else just TF
  const label = item.tradeId ? (() => { const t = getTrades().find(x => x.id === item.tradeId); return t ? t.symbol + ' · ' + item.tf : item.tf; })() : item.tf;
  document.getElementById('lb-tf-label').textContent = label;
  document.getElementById('lb-counter').textContent = `${currentLightboxIndex+1} / ${currentLightboxImages.length}`;
  const cw = document.getElementById('lb-comment-wrap'); const ct = document.getElementById('lb-comment-text');
  if (cw && ct) { if (item.comment) { ct.textContent = item.comment; cw.style.display = 'block'; } else { cw.style.display = 'none'; } }
  resetLbTransform();
}
function toggleLightboxZoom() { if (lbZoomed) { resetLbTransform(); } else { lbScale = 2.5; lbTransX = 0; lbTransY = 0; updateLightboxTransform(); } }
function nextImage() { if (currentLightboxImages.length > 1) { currentLightboxIndex = (currentLightboxIndex+1) % currentLightboxImages.length; updateLightbox(); } }
function prevImage() { if (currentLightboxImages.length > 1) { currentLightboxIndex = (currentLightboxIndex-1+currentLightboxImages.length) % currentLightboxImages.length; updateLightbox(); } }
document.addEventListener('wheel', e => { const lb = document.getElementById('lightbox'); if (!lb || !lb.classList.contains('open')) return; e.preventDefault(); const wrap = document.getElementById('lightboxImgWrap'); if (!wrap) return; const zf = e.deltaY < 0 ? 1.15 : 0.87; lbScale = Math.max(1, Math.min(8, lbScale*zf)); if (lbScale === 1) { lbTransX = 0; lbTransY = 0; } const rect = wrap.getBoundingClientRect(); const mx = e.clientX-rect.left-rect.width/2; const my = e.clientY-rect.top-rect.height/2; if (lbScale > 1) { lbTransX += mx*(1-zf)*0.3; lbTransY += my*(1-zf)*0.3; } updateLightboxTransform(); }, { passive: false });
document.addEventListener('mousedown', e => { const lb = document.getElementById('lightbox'); if (!lb || !lb.classList.contains('open')) return; const wrap = document.getElementById('lightboxImgWrap'); if (!wrap || !wrap.contains(e.target)) return; if (!lbZoomed) { toggleLightboxZoom(); return; } lbDragging = true; lbDragStartX = e.clientX-lbTransX; lbDragStartY = e.clientY-lbTransY; wrap.classList.add('dragging'); e.preventDefault(); });
document.addEventListener('mousemove', e => { if (!lbDragging) return; lbTransX = e.clientX-lbDragStartX; lbTransY = e.clientY-lbDragStartY; const img = document.getElementById('lightbox-img'); if (img) { img.style.transition = 'none'; img.style.transform = `scale(${lbScale}) translate(${lbTransX/lbScale}px,${lbTransY/lbScale}px)`; } });
document.addEventListener('mouseup', e => { if (!lbDragging) return; lbDragging = false; const wrap = document.getElementById('lightboxImgWrap'); if (wrap) wrap.classList.remove('dragging'); const img = document.getElementById('lightbox-img'); if (img) img.style.transition = 'transform 0.1s ease'; });
window.addEventListener('blur', () => { if (!lbDragging) return; lbDragging = false; const wrap = document.getElementById('lightboxImgWrap'); if (wrap) wrap.classList.remove('dragging'); const img = document.getElementById('lightbox-img'); if (img) img.style.transition = 'transform 0.1s ease'; });
document.addEventListener('keydown', e => { const lb = document.getElementById('lightbox'); if (!lb || !lb.classList.contains('open')) return; if (e.key === 'ArrowRight') nextImage(); if (e.key === 'ArrowLeft') prevImage(); if (e.key === 'Escape') closeLightbox(); });
