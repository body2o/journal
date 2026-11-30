// ============================================================
// EXAMPLES PAGE — Trade Chart Gallery
// ============================================================
window._exampleImgMap = {};
let _examplesRenderSeq = 0;

async function renderExamplesPage() {
  const seq = ++_examplesRenderSeq;
  const grid = document.getElementById('examples-grid');
  const empty = document.getElementById('examples-empty');
  const filterSel = document.getElementById('examples-filter');
  if (!grid) return;

  const filter = filterSel ? filterSel.value : 'all';
  const allTrades = getTrades();
  const nextImgMap = {};

  // Collect trades that have images (from charts OR from linked daily logs)
  const examples = [];
  for (const t of allTrades) {
    if (filter === 'wins' && t.result !== 'Win') continue;
    if (filter === 'losses' && t.result !== 'Loss') continue;

    const flatImages = [];
    const seenKeys = new Set();

    // 1) Trade's own charts
    if (t.charts) {
      for (const [tf, chart] of Object.entries(t.charts)) {
        if (!chart || !chart.images || !chart.images.length) continue;
        for (const key of chart.images) {
          if (seenKeys.has(key)) continue;
          seenKeys.add(key);
          try {
            if (typeof key === 'string' && key.startsWith('data:')) {
              flatImages.push({ dataUrl: key, tf, comment: chart.comment || '' });
            } else {
              const blobUrl = await ImgStore.get(key);
              if (seq !== _examplesRenderSeq) return;
              if (blobUrl) flatImages.push({ dataUrl: blobUrl, tf, comment: chart.comment || '' });
            }
          } catch(e) { console.warn('ImgStore.get failed:', key, e); }
        }
      }
    }

    // 2) Images from daily logs linked to this trade via imageLinks
    for (const log of Object.values(dailyLogs)) {
      if (!log || !log.timeframeData) continue;
      if (log.accountId && log.accountId !== currentAccountId) continue;
      for (const [tf, entry] of Object.entries(log.timeframeData)) {
        if (!entry) continue;
        const images = entry.images || [];
        const imageLinks = entry.imageLinks || [];
        for (let i = 0; i < imageLinks.length; i++) {
          if (imageLinks[i] === t.id && images[i]) {
            const key = images[i];
            if (seenKeys.has(key)) continue;
            seenKeys.add(key);
            try {
              if (typeof key === 'string' && key.startsWith('data:')) {
                flatImages.push({ dataUrl: key, tf, comment: entry.comment || '' });
              } else {
                const blobUrl = await ImgStore.get(key);
                if (seq !== _examplesRenderSeq) return;
                if (blobUrl) flatImages.push({ dataUrl: blobUrl, tf, comment: entry.comment || '' });
              }
            } catch(e) { console.warn('ImgStore.get failed:', key, e); }
          }
        }
      }
    }

    if (!flatImages.length) continue;
    nextImgMap[t.id] = flatImages;
    examples.push(t);
  }

  if (seq !== _examplesRenderSeq) return;
  window._exampleImgMap = nextImgMap;

  // Sort by date descending
  examples.sort((a, b) => new Date(b.date) - new Date(a.date));

  if (!examples.length) {
    grid.innerHTML = '';
    if (empty) empty.style.display = 'block';
    return;
  }
  if (empty) empty.style.display = 'none';

  grid.innerHTML = examples.map(t => {
    const pct = num(t.resultPct);
    const isWin = pct > 0;
    const isBE = t.result === 'BE';
    const pctColor = isBE ? 'var(--text2)' : isWin ? 'var(--green)' : 'var(--red)';
    const dirClass = t.direction === 'Long' ? 'long' : 'short';
    const dateStr = t.date ? t.date.slice(0, 10) : '';
    const flatImgs = window._exampleImgMap[t.id] || [];
    const totalImgs = flatImgs.length;
    const firstImg = flatImgs[0];

    const carouselHtml = totalImgs > 0 ? `
      <div class="example-carousel" id="ex-carousel-${esc(t.id)}" data-idx="0">
        <img src="${esc(firstImg.dataUrl)}" id="ex-img-${esc(t.id)}" alt="${esc(firstImg.tf)}" onclick="openExampleLightbox(${jsAttr(t.id)},0)" style="cursor:pointer">
        <div class="example-chart-label" id="ex-tf-${esc(t.id)}">${esc(firstImg.tf)}</div>
        ${totalImgs > 1 ? `
          <button class="example-carousel-arrow left" onclick="event.stopPropagation();exampleSlide(${jsAttr(t.id)},-1)">&#8249;</button>
          <button class="example-carousel-arrow right" onclick="event.stopPropagation();exampleSlide(${jsAttr(t.id)},1)">&#8250;</button>
          <div class="example-carousel-counter" id="ex-counter-${esc(t.id)}">1 / ${totalImgs}</div>
        ` : ''}
      </div>
    ` : '';

    const notesHtml = t.notes ? `<div class="example-notes" dir="auto">${esc(t.notes)}</div>` : '';
    const tagsHtml = (t.tags && t.tags.length) ? `<div class="example-tags">${t.tags.map(tag => `<span class="tag-chip tag-color-${getTagColorIndex(tag)}">${esc(tag)}</span>`).join('')}</div>` : '';
    const metaParts = [t.session ? esc(t.session) : '', dateStr].filter(Boolean).join(' · ');

    return `<div class="example-card">
      <div class="example-card-header">
        <span class="example-symbol">${esc(t.symbol)}</span>
        <span class="badge ${dirClass === 'long' ? 'badge-long' : 'badge-short'}">${esc(t.direction)}</span>
        <div class="example-meta">
          <span class="example-date">${metaParts}</span>
        </div>
        <span class="example-result" style="color:${pctColor}">${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%</span>
      </div>
      ${carouselHtml}
      ${notesHtml}
      ${tagsHtml}
    </div>`;
  }).join('');
}

function exampleSlide(tradeId, dir) {
  const imgs = window._exampleImgMap[tradeId];
  if (!imgs || imgs.length < 2) return;
  const carousel = document.getElementById('ex-carousel-' + tradeId);
  const imgEl = document.getElementById('ex-img-' + tradeId);
  const counterEl = document.getElementById('ex-counter-' + tradeId);
  const tfLabel = document.getElementById('ex-tf-' + tradeId);
  if (!carousel || !imgEl) return;

  let cur = parseInt(carousel.dataset.idx) || 0;
  let next = cur + dir;
  if (next < 0) next = imgs.length - 1;
  if (next >= imgs.length) next = 0;

  carousel.dataset.idx = next;
  const img = imgs[next];
  imgEl.src = img.dataUrl;
  imgEl.onclick = function() { openExampleLightbox(tradeId, next); };

  if (tfLabel) tfLabel.textContent = img.tf;
  if (counterEl) counterEl.textContent = (next + 1) + ' / ' + imgs.length;
}

function openExampleLightbox(tradeId, startIdx) {
  // Collect ALL images from ALL examples (all trades), sorted newest first
  const allTrades = getTrades();
  const sorted = [...allTrades].sort((a, b) => new Date(b.date) - new Date(a.date));
  const allImgs = [];
  let clickedGlobalIdx = 0;
  for (const t of sorted) {
    const imgs = window._exampleImgMap[t.id];
    if (imgs) {
      for (let i = 0; i < imgs.length; i++) {
        if (t.id === tradeId && i === startIdx) clickedGlobalIdx = allImgs.length;
        allImgs.push({ ...imgs[i], tradeId: t.id });
      }
    }
  }
  if (!allImgs.length) return;

  currentLightboxImages = allImgs;
  currentLightboxIndex = clickedGlobalIdx;
  resetLbTransform();
  updateLightbox();
  document.getElementById('lightbox').classList.add('open');
}
