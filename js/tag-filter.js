// ============================================================
// TAG FILTER PAGE
// ============================================================
let activeFilterTags = new Set();
let filterMode = 'any'; // 'any' or 'all'
let activeAdherenceFilter = 'all'; // 'all' | 'followed' | 'broken' | 'unscored'
let activeFilterEmotion = null; // string | null

function setFilterMode(mode) {
  filterMode = mode === 'all' ? 'all' : 'any';
  const anyBtn = document.getElementById('filter-mode-any');
  const allBtn = document.getElementById('filter-mode-all');
  if (anyBtn) anyBtn.className = 'btn btn-sm ' + (filterMode === 'any' ? 'btn-primary' : 'btn-ghost');
  if (allBtn) allBtn.className = 'btn btn-sm ' + (filterMode === 'all' ? 'btn-primary' : 'btn-ghost');
  renderFilterResults();
}

function setAdherenceFilter(bucket) {
  activeAdherenceFilter = (activeAdherenceFilter === bucket && bucket !== 'all') ? 'all' : bucket;
  renderFilterDisciplineControls();
  renderDisciplineReview();
  renderFilterResults();
}

function toggleFilterEmotion(emotion) {
  const key = String(emotion || '').trim();
  if (!key) return;
  activeFilterEmotion = (activeFilterEmotion && activeFilterEmotion.toLowerCase() === key.toLowerCase()) ? null : key;
  renderFilterDisciplineControls();
  renderDisciplineReview();
  renderFilterResults();
}

function clearAllReviewFilters() {
  activeFilterTags.clear();
  activeAdherenceFilter = 'all';
  activeFilterEmotion = null;
  renderFilterTagButtons();
  renderFilterDisciplineControls();
  renderDisciplineReview();
  renderFilterResults();
}

function renderTagFilterPage() {
  renderGlobalTagChips();
  renderFilterTagButtons();
  renderFilterDisciplineControls();
  renderDisciplineReview();
  renderTagBreakdown();
  renderFilterResults();
  renderTagCombos();
  renderInlineTagPicker();
}

function renderGlobalTagChips() {
  const wrap = document.getElementById('global-tag-chips');
  if (!wrap) return;
  const tags = getAllTags();
  wrap.innerHTML = '';
  if (!tags.length) {
    wrap.innerHTML = '<span style="font-size:13px;color:var(--text3);">No tags yet. Add your first tag above.</span>';
    return;
  }
  tags.forEach(tag => {
    const chip = document.createElement('span');
    chip.className = `tag-manage-chip tag-color-${getTagColorIndex(tag)}`;
    chip.appendChild(document.createTextNode(tag));
    const btn = document.createElement('span');
    btn.title = 'Delete tag';
    btn.style.cssText = 'opacity:.6;cursor:pointer;font-size:11px;margin-left:4px;';
    btn.textContent = '×';
    btn.addEventListener('click', (e) => { e.stopPropagation(); deleteGlobalTag(tag); });
    chip.appendChild(btn);
    wrap.appendChild(chip);
  });
}

function renderFilterTagButtons() {
  const wrap = document.getElementById('filter-tag-buttons');
  if (!wrap) return;
  const tags = getAllTags();
  if (!tags.length) {
    wrap.innerHTML = '<span style="font-size:13px;color:var(--text3);">Create tags first to filter by them.</span>';
    return;
  }
  wrap.innerHTML = tags.map(tag => {
    const active = activeFilterTags.has(tag);
    const ci = getTagColorIndex(tag);
    return `<button type="button" class="filter-tag-btn tag-color-${ci} ${active ? 'active' : ''}" onclick="toggleFilterTag(${jsAttr(tag)})" style="${active ? '' : 'background:var(--surface2);border-color:var(--border2);color:var(--text2);'}">${esc(tag)}</button>`;
  }).join('');
}

function toggleFilterTag(tag) {
  if (activeFilterTags.has(tag)) activeFilterTags.delete(tag);
  else activeFilterTags.add(tag);
  renderFilterTagButtons();
  renderFilterDisciplineControls();
  renderFilterResults();
}

function renderFilterDisciplineControls() {
  const adhWrap = document.getElementById('filter-adherence-buttons');
  if (adhWrap) {
    const opts = [
      { id: 'all', label: 'All Trades' },
      { id: 'followed', label: 'Followed Plan (>=80%)' },
      { id: 'broken', label: 'Rule Break (<80%)' },
      { id: 'unscored', label: 'Unscored' }
    ];
    adhWrap.innerHTML = opts.map(o => {
      const active = activeAdherenceFilter === o.id;
      return `<button type="button" class="disc-filter-btn${active ? ' active' : ''}" aria-pressed="${active ? 'true' : 'false'}" onclick="setAdherenceFilter(${jsAttr(o.id)})">${esc(o.label)}</button>`;
    }).join('');
  }

  const emoWrap = document.getElementById('filter-emotion-buttons');
  if (emoWrap) {
    const allTrades = getTrades().filter(t => t.result !== 'Open');
    const breakdown = Stats.calcEmotionBreakdown(allTrades);
    if (!breakdown.length) {
      emoWrap.innerHTML = '<span style="font-size:12.5px;color:var(--text3);">No mindset tags logged on trades yet.</span>';
    } else {
      emoWrap.innerHTML = breakdown.map(row => {
        const active = activeFilterEmotion && activeFilterEmotion.toLowerCase() === row.emotion.toLowerCase();
        const grp = typeof getEmotionGroup === 'function' ? getEmotionGroup(row.emotion) : 'constructive';
        return `<button type="button" class="emotion-btn emotion-${grp}${active ? ' active' : ''}" aria-pressed="${active ? 'true' : 'false'}" onclick="toggleFilterEmotion(${jsAttr(row.emotion)})">${esc(row.emotion)} <span class="emotion-count">${row.count}</span></button>`;
      }).join('');
    }
  }

  const clearBtn = document.getElementById('filter-clear-btn');
  if (clearBtn) {
    const hasAny = activeFilterTags.size > 0 || activeAdherenceFilter !== 'all' || !!activeFilterEmotion;
    clearBtn.style.display = hasAny ? 'inline-flex' : 'none';
  }
}

function renderDisciplineReview() {
  const summaryEl = document.getElementById('disc-adherence-summary');
  const tbody = document.getElementById('disc-emotion-tbody');
  if (!summaryEl && !tbody) return;

  const allTrades = getTrades().filter(t => t.result !== 'Open');
  const adh = Stats.calcAdherenceStats(allTrades, 80);

  if (summaryEl) {
    const avgTier = typeof getAdherenceTier === 'function' ? getAdherenceTier(adh.avgScore, false) : 'none';
    const fmtPnl = (val, count) => {
      if (!count) return '—';
      return (val >= 0 ? '+' : '') + val.toFixed(2) + '%';
    };
    const pnlCls = (val, count) => !count ? '' : (val > 0 ? 'pnl-pos' : val < 0 ? 'pnl-neg' : '');

    summaryEl.innerHTML = `
      <div class="adherence-bucket-card static">
        <div class="adherence-bucket-head">
          <span class="adherence-bucket-lbl">Avg Rule Adherence</span>
          <span class="adherence-bucket-count">${adh.scoredCount} scored</span>
        </div>
        <div class="adherence-bucket-val disc-${avgTier}">${adh.avgScore !== null ? adh.avgScore + '%' : '—'}</div>
        <div class="adherence-bucket-meta">${adh.missedRequiredCount ? `${adh.missedRequiredCount} missed required` : (adh.scoredCount ? 'All required rules met' : 'Tick pre-trade rules in Journal')}</div>
      </div>
      <button type="button" class="adherence-bucket-card interactive${activeAdherenceFilter === 'followed' ? ' active' : ''}" aria-pressed="${activeAdherenceFilter === 'followed' ? 'true' : 'false'}" onclick="setAdherenceFilter('followed')">
        <div class="adherence-bucket-head">
          <span class="adherence-bucket-lbl">Followed Plan (&gt;=80%)</span>
          <span class="adherence-bucket-count">${adh.followed.count} ${adh.followed.count === 1 ? 'trade' : 'trades'}</span>
        </div>
        <div class="adherence-bucket-val ${adh.followed.winRate !== null ? (adh.followed.winRate >= 50 ? 'pnl-pos' : 'pnl-neg') : ''}">${adh.followed.winRate !== null ? adh.followed.winRate + '% WR' : '—'}</div>
        <div class="adherence-bucket-meta">Net <span class="${pnlCls(adh.followed.totalPnl, adh.followed.count)}">${fmtPnl(adh.followed.totalPnl, adh.followed.count)}</span> · Avg ${fmtPnl(adh.followed.avgPnl, adh.followed.count)}</div>
      </button>
      <button type="button" class="adherence-bucket-card interactive${activeAdherenceFilter === 'broken' ? ' active' : ''}" aria-pressed="${activeAdherenceFilter === 'broken' ? 'true' : 'false'}" onclick="setAdherenceFilter('broken')">
        <div class="adherence-bucket-head">
          <span class="adherence-bucket-lbl">Broke Rules (&lt;80%)</span>
          <span class="adherence-bucket-count">${adh.broken.count} ${adh.broken.count === 1 ? 'trade' : 'trades'}</span>
        </div>
        <div class="adherence-bucket-val ${adh.broken.winRate !== null ? (adh.broken.winRate >= 50 ? 'pnl-pos' : 'pnl-neg') : ''}">${adh.broken.winRate !== null ? adh.broken.winRate + '% WR' : '—'}</div>
        <div class="adherence-bucket-meta">Net <span class="${pnlCls(adh.broken.totalPnl, adh.broken.count)}">${fmtPnl(adh.broken.totalPnl, adh.broken.count)}</span> · Avg ${fmtPnl(adh.broken.avgPnl, adh.broken.count)}</div>
      </button>
    `;
  }

  if (tbody) {
    const rows = Stats.calcEmotionBreakdown(allTrades);
    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:var(--text3);padding:20px;">Log mindset tags on trades in the Journal to see which emotional states help or hurt performance.</td></tr>';
      return;
    }
    tbody.innerHTML = rows.map(r => {
      const grp = typeof getEmotionGroup === 'function' ? getEmotionGroup(r.emotion) : 'constructive';
      const active = activeFilterEmotion && activeFilterEmotion.toLowerCase() === r.emotion.toLowerCase();
      const wrColor = r.winRate === null ? 'var(--text3)' : r.winRate >= 50 ? 'var(--green)' : 'var(--red)';
      const pnlColor = r.totalPnl > 0 ? 'var(--green)' : r.totalPnl < 0 ? 'var(--red)' : 'var(--text2)';
      const avgColor = r.avgPnl > 0 ? 'var(--green)' : r.avgPnl < 0 ? 'var(--red)' : 'var(--text2)';
      return `<tr class="emotion-table-row${active ? ' active' : ''}" onclick="toggleFilterEmotion(${jsAttr(r.emotion)})" title="Click to filter trades by ${esc(r.emotion)}">
        <td style="font-weight:600;color:var(--text);">${esc(r.emotion)}</td>
        <td><span class="emotion-kind-label emotion-kind-${grp}">${grp === 'risk' ? 'Risk' : 'Constructive'}</span></td>
        <td class="num" style="color:var(--text2);font-weight:600;">${r.count}</td>
        <td class="num" style="color:${wrColor};font-weight:600;">${r.winRate !== null ? r.winRate + '%' : '—'}</td>
        <td class="num" style="color:${pnlColor};font-weight:600;">${r.totalPnl >= 0 ? '+' : ''}${r.totalPnl.toFixed(2)}%</td>
        <td class="num" style="color:${avgColor};">${r.avgPnl >= 0 ? '+' : ''}${r.avgPnl.toFixed(2)}%</td>
      </tr>`;
    }).join('');
  }
}

function getFilteredTrades() {
  let trades = getTrades().filter(t => t.result !== 'Open');

  if (activeFilterTags.size) {
    trades = trades.filter(t => {
      const tradeTags = t.tags || [];
      if (filterMode === 'any') return [...activeFilterTags].some(ft => tradeTags.includes(ft));
      return [...activeFilterTags].every(ft => tradeTags.includes(ft));
    });
  }

  if (activeAdherenceFilter !== 'all') {
    trades = trades.filter(t => {
      const cl = t.checklist;
      const hasScore = !!(cl && cl.score !== null && cl.score !== undefined && !isNaN(cl.score) && cl.total > 0);
      if (activeAdherenceFilter === 'unscored') return !hasScore;
      if (!hasScore) return false;
      if (activeAdherenceFilter === 'followed') return cl.score >= 80;
      if (activeAdherenceFilter === 'broken') return cl.score < 80;
      return true;
    });
  }

  if (activeFilterEmotion) {
    const target = activeFilterEmotion.toLowerCase();
    trades = trades.filter(t => Array.isArray(t.emotions) && t.emotions.some(e => String(e).toLowerCase() === target));
  }

  return trades;
}

function renderFilterResults() {
  const trades = getFilteredTrades();
  const wins = trades.filter(t => t.result === 'Win').length;
  const losses = trades.filter(t => t.result === 'Loss').length;
  const wr = (wins + losses) > 0 ? Math.round(wins / (wins + losses) * 100) : null;
  const rrs = trades.filter(t => t.rr != null && !isNaN(parseFloat(t.rr))).map(t => parseFloat(t.rr));
  const avgRR = rrs.length ? (rrs.reduce((a,b)=>a+b,0)/rrs.length).toFixed(2) + '%' : null;
  const totalPnl = trades.reduce((s,t) => s + (t.resultPct||0), 0);

  // Update stat cards
  document.getElementById('fstat-count').textContent = trades.length;
  document.getElementById('fstat-wr').textContent = wr !== null ? wr + '%' : '—';
  document.getElementById('fstat-wr').style.color = wr !== null ? (wr >= 50 ? 'var(--green)' : 'var(--red)') : 'var(--text3)';
  document.getElementById('fstat-wr-bar').style.width = (wr || 0) + '%';
  document.getElementById('fstat-wr-bar').style.background = (wr !== null && wr >= 50) ? 'var(--green)' : 'var(--red)';
  document.getElementById('fstat-rr').textContent = avgRR || '—';
  const pnlEl = document.getElementById('fstat-pnl');
  pnlEl.title = 'Sum of each trade\'s result % (not compounded)';
  pnlEl.textContent = trades.length ? (totalPnl >= 0 ? '+' : '') + totalPnl.toFixed(2) + '%' : '—';
  pnlEl.style.color = totalPnl > 0 ? 'var(--green)' : totalPnl < 0 ? 'var(--red)' : 'var(--text2)';

  // Title
  const hasFilters = activeFilterTags.size > 0 || activeAdherenceFilter !== 'all' || !!activeFilterEmotion;
  const title = document.getElementById('filter-list-title');
  if (title) title.textContent = hasFilters ? `Matched Trades (${trades.length})` : `All Trades (${trades.length})`;

  // Trade list
  const list = document.getElementById('filter-trades-list');
  if (!list) return;
  if (!trades.length) {
    list.innerHTML = `<div class="filter-no-results">No trades match the selected filters.</div>`;
    return;
  }

  const editIcon = typeof icon === 'function' ? icon('edit', 13) : 'Edit';

  list.innerHTML = [...trades].sort((a,b) => new Date(b.date) - new Date(a.date)).map(t => {
    const pct = num(t.resultPct);
    const isWin = t.result === 'Win';
    const isBE = t.result === 'BE';
    const pctColor = isBE ? 'var(--text2)' : isWin ? 'var(--green)' : 'var(--red)';
    const tradeTags = (t.tags || []).map(tag => `<span class="tag-chip tag-color-${getTagColorIndex(tag)}">${esc(tag)}</span>`).join('');
    const dateStr = t.date ? t.date.slice(0,10) : '';
    const metaParts = [];
    if (t.rr) metaParts.push('Max ' + esc(t.rr) + '%');
    if (t.session) metaParts.push(esc(t.session));
    if (typeof formatDisciplineMeta === 'function') metaParts.push(...formatDisciplineMeta(t));
    return `<div class="filter-trade-row">
      <div style="min-width:96px;">
        <div class="symbol">${esc(t.symbol)}</div>
        <div style="font-size:11.5px;color:var(--text3);font-family:var(--font-num);margin-top:2px;">${dateStr}</div>
      </div>
      <span class="badge ${t.direction === 'Long' ? 'badge-long' : 'badge-short'}">${esc(t.direction)}</span>
      <div style="font-size:15px;font-weight:700;font-family:var(--font-num);color:${pctColor};min-width:74px;">${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%</div>
      ${metaParts.length ? `<span class="trade-meta-inline">${metaParts.join(' <span class="meta-sep">·</span> ')}</span>` : ''}
      <div style="display:flex;flex-wrap:wrap;gap:4px;flex:1;">${tradeTags}</div>
      ${t.notes ? `<div dir="auto" style="color:var(--text2);font-size:12.5px;flex:1;min-width:120px;">${esc(t.notes)}</div>` : ''}
      <button type="button" class="action-btn" onclick="openModal(${jsAttr(t.id)})" title="Edit trade" aria-label="Edit ${esc(t.symbol)}">${editIcon}</button>
    </div>`;
  }).join('');
}

function renderTagBreakdown() {
  const tbody = document.getElementById('tag-breakdown-tbody');
  if (!tbody) return;
  const tags = getAllTags();
  if (!tags.length) { tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:var(--text3);padding:20px;">No tags yet</td></tr>'; return; }
  const allTrades = getTrades().filter(t => t.result !== 'Open');

  tbody.innerHTML = tags.map(tag => {
    const tagged = allTrades.filter(t => (t.tags||[]).includes(tag));
    const wins = tagged.filter(t => t.result === 'Win').length;
    const losses = tagged.filter(t => t.result === 'Loss').length;
    const wr = wins + losses > 0 ? Math.round(wins / (wins + losses) * 100) : null;
    const rrs = tagged.filter(t => t.rr != null && !isNaN(parseFloat(t.rr))).map(t => parseFloat(t.rr));
    const avgRR = rrs.length ? (rrs.reduce((a,b)=>a+b,0)/rrs.length).toFixed(2) + '%' : '—';
    const totalPnl = tagged.reduce((s,t) => s + (t.resultPct||0), 0);
    const wrColor = wr === null ? 'var(--text3)' : wr >= 50 ? 'var(--green)' : 'var(--red)';
    const ci = getTagColorIndex(tag);
    return `<tr>
      <td><span class="tag-chip tag-color-${ci}">${esc(tag)}</span></td>
      <td class="num" style="color:var(--text2);font-weight:600;">${tagged.length}</td>
      <td class="num" style="color:${wrColor};font-weight:600;">${wr !== null ? wr + '%' : '—'}</td>
      <td class="num" style="color:var(--green);font-weight:600;">${wins}</td>
      <td class="num" style="color:var(--red);font-weight:600;">${losses}</td>
      <td class="num" style="color:var(--cyan);">${avgRR}</td>
      <td class="num" style="color:${totalPnl >= 0 ? 'var(--green)' : 'var(--red)'};font-weight:600;">${tagged.length ? (totalPnl >= 0 ? '+' : '') + totalPnl.toFixed(2) + '%' : '—'}</td>
    </tr>`;
  }).join('');
}

function renderTagCombos() {
  const container = document.getElementById('tag-combos-container');
  if (!container) return;

  const minSize = parseInt(document.getElementById('combo-min-size')?.value || '2');
  const minTrades = parseInt(document.getElementById('combo-min-trades')?.value || '1');
  const allTrades = getTrades().filter(t => t.result !== 'Open' && t.tags && t.tags.length >= minSize);

  if (!allTrades.length) {
    container.innerHTML = `<div style="text-align:center;padding:30px 20px;color:var(--text3);font-size:13px;">No trades with ${minSize}+ tags yet.</div>`;
    return;
  }

  // Count combos — generate unique subsets of size minSize..maxSize (capped to keep UI responsive)
  const MAX_COMBO_LEN = 5;
  const comboMap = new Map();
  allTrades.forEach(trade => {
    const tags = [...new Set(trade.tags)].sort().slice(0, 12);
    if (tags.length < minSize) return;
    const subsets = [];
    const maxLen = Math.min(tags.length, Math.max(minSize, MAX_COMBO_LEN));
    const gen = (start, curr) => {
      if (curr.length >= minSize) subsets.push([...curr]);
      if (curr.length === maxLen) return;
      for (let i = start; i < tags.length; i++) {
        curr.push(tags[i]);
        gen(i + 1, curr);
        curr.pop();
      }
    };
    gen(0, []);
    subsets.forEach(subset => {
      const key = subset.join(' + ');
      if (!comboMap.has(key)) comboMap.set(key, { tags: subset, trades: [] });
      comboMap.get(key).trades.push(trade);
    });
  });

  // Filter by minTrades and compute stats
  const combos = [];
  comboMap.forEach((val, key) => {
    if (val.trades.length < minTrades) return;
    const trades = val.trades;
    const wins = trades.filter(t => t.result === 'Win').length;
    const losses = trades.filter(t => t.result === 'Loss').length;
    const wr = wins + losses > 0 ? Math.round(wins / (wins + losses) * 100) : null;
    const totalPnl = trades.reduce((s, t) => s + (t.resultPct || 0), 0);
    const rrs = trades.filter(t => t.rr != null && !isNaN(parseFloat(t.rr))).map(t => parseFloat(t.rr));
    const avgRR = rrs.length ? (rrs.reduce((a,b)=>a+b,0)/rrs.length).toFixed(2) + '%' : null;
    combos.push({ key, tags: val.tags, count: trades.length, wins, losses, wr, totalPnl, avgRR });
  });

  if (!combos.length) {
    container.innerHTML = '<div style="text-align:center;padding:30px 20px;color:var(--text3);font-size:13px;">No combos found with current filters.</div>';
    return;
  }

  // Sort by count desc, then by win rate desc
  combos.sort((a, b) => b.count - a.count || (b.wr||0) - (a.wr||0));

  const top = combos.slice(0, 20);

  container.innerHTML = `
    <div class="table-wrap">
      <table>
        <thead><tr>
          <th>Tag Combo</th>
          <th class="num">Trades</th>
          <th class="num">Win Rate</th>
          <th class="num">W / L</th>
          <th class="num">Avg Max %</th>
          <th class="num">P&amp;L</th>
        </tr></thead>
        <tbody>
          ${top.map((c, i) => {
            const wrColor = c.wr === null ? 'var(--text3)' : c.wr >= 50 ? 'var(--green)' : 'var(--red)';
            const pnlColor = c.totalPnl > 0 ? 'var(--green)' : c.totalPnl < 0 ? 'var(--red)' : 'var(--text2)';
            const rankStr = String(i + 1).padStart(2, '0');
            const tagChips = c.tags.map(tag => `<span class="tag-chip tag-color-${getTagColorIndex(tag)}">${esc(tag)}</span>`).join('<span style="color:var(--text3);font-size:11px;margin:0 2px;">+</span>');
            return `<tr>
              <td>
                <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                  <span style="font-family:var(--font-num);font-size:11px;color:var(--text3);min-width:20px;">${rankStr}</span>
                  ${tagChips}
                </div>
              </td>
              <td class="num" style="font-weight:600;color:var(--text2);">${c.count}</td>
              <td class="num" style="font-weight:600;color:${wrColor};">${c.wr !== null ? c.wr + '%' : '—'}</td>
              <td class="num"><span style="color:var(--green);font-weight:600;">${c.wins}</span><span style="color:var(--text3);margin:0 3px;">/</span><span style="color:var(--red);font-weight:600;">${c.losses}</span></td>
              <td class="num" style="color:var(--cyan);">${c.avgRR || '—'}</td>
              <td class="num" style="font-weight:600;color:${pnlColor};">${c.count ? (c.totalPnl >= 0 ? '+' : '') + c.totalPnl.toFixed(2) + '%' : '—'}</td>
            </tr>`;
          }).join('')}
        </tbody>
      </table>
    </div>
  `;
}
