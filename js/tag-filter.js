// ============================================================
// TAG FILTER PAGE
// ============================================================
let activeFilterTags = new Set();
let filterMode = 'any'; // 'any' or 'all'

function setFilterMode(mode) {
  filterMode = mode === 'all' ? 'all' : 'any';
  const anyBtn = document.getElementById('filter-mode-any');
  const allBtn = document.getElementById('filter-mode-all');
  if (anyBtn) anyBtn.className = 'btn btn-sm ' + (filterMode === 'any' ? 'btn-primary' : 'btn-ghost');
  if (allBtn) allBtn.className = 'btn btn-sm ' + (filterMode === 'all' ? 'btn-primary' : 'btn-ghost');
  renderFilterResults();
}

function renderTagFilterPage() {
  renderGlobalTagChips();
  renderFilterTagButtons();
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
    chip.appendChild(document.createTextNode('🏷️ ' + tag + ' '));
    const btn = document.createElement('span');
    btn.title = 'Delete tag';
    btn.style.cssText = 'opacity:.5;cursor:pointer;font-size:10px;margin-left:4px;';
    btn.textContent = '✕';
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
    return `<button class="filter-tag-btn tag-color-${ci} ${active ? 'active' : ''}" onclick="toggleFilterTag(${jsAttr(tag)})" style="${active ? '' : 'background:var(--surface2);border-color:var(--border2);color:var(--text2);'}">🏷️ ${esc(tag)}</button>`;
  }).join('');
}

function toggleFilterTag(tag) {
  if (activeFilterTags.has(tag)) activeFilterTags.delete(tag);
  else activeFilterTags.add(tag);
  renderFilterTagButtons();
  renderFilterResults();
}

function getFilteredTrades() {
  const allTrades = getTrades().filter(t => t.result !== 'Open');
  if (!activeFilterTags.size) return allTrades;
  return allTrades.filter(t => {
    const tradeTags = t.tags || [];
    if (filterMode === 'any') return [...activeFilterTags].some(ft => tradeTags.includes(ft));
    return [...activeFilterTags].every(ft => tradeTags.includes(ft));
  });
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
  const title = document.getElementById('filter-list-title');
  if (title) title.textContent = activeFilterTags.size ? `Matched Trades (${trades.length})` : `All Trades (${trades.length})`;

  // Trade list
  const list = document.getElementById('filter-trades-list');
  if (!list) return;
  if (!trades.length) {
    list.innerHTML = `<div class="filter-no-results">No trades match the selected filters.</div>`;
    return;
  }

  list.innerHTML = trades.sort((a,b) => new Date(b.date) - new Date(a.date)).map(t => {
    const pct = num(t.resultPct);
    const isWin = t.result === 'Win';
    const isBE = t.result === 'BE';
    const pctColor = isBE ? 'var(--text2)' : isWin ? 'var(--green)' : 'var(--red)';
    const borderCol = isBE ? 'var(--border2)' : isWin ? 'var(--green)' : 'var(--red)';
    const tradeTags = (t.tags || []).map(tag => `<span class="tag-chip tag-color-${getTagColorIndex(tag)}">${esc(tag)}</span>`).join('');
    const dateStr = t.date ? t.date.slice(0,10) : '';
    return `<div class="filter-trade-row" style="border-left:3px solid ${borderCol};">
      <div style="min-width:90px;">
        <div style="font-size:15px;font-weight:800;font-family:'JetBrains Mono',monospace;color:var(--accent2);">${esc(t.symbol)}</div>
        <div style="font-size:11px;color:var(--text3);margin-top:2px;">${dateStr}</div>
      </div>
      <span class="badge ${t.direction === 'Long' ? 'badge-long' : 'badge-short'}">${t.direction === 'Long' ? '▲' : '▼'} ${esc(t.direction)}</span>
      <div style="font-size:18px;font-weight:800;font-family:'JetBrains Mono',monospace;color:${pctColor};min-width:72px;">${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%</div>
      ${t.rr ? `<span style="font-size:12px;color:var(--cyan);font-family:'JetBrains Mono',monospace;">Max ${esc(t.rr)}%</span>` : ''}
      ${t.session ? `<span style="color:var(--text3);font-size:12px;background:var(--surface3);padding:3px 8px;border-radius:6px;">${esc(t.session)}</span>` : ''}
      <div style="display:flex;flex-wrap:wrap;gap:4px;flex:1;">${tradeTags}</div>
      ${t.notes ? `<div dir="auto" style="color:var(--text2);font-size:12px;font-style:italic;flex:1;min-width:120px;">"${esc(t.notes)}"</div>` : ''}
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
      <td><span class="tag-chip tag-color-${ci}">🏷️ ${esc(tag)}</span></td>
      <td style="font-family:'JetBrains Mono',monospace;color:var(--accent2);font-weight:700;">${tagged.length}</td>
      <td style="color:${wrColor};font-weight:700;font-family:'JetBrains Mono',monospace;">${wr !== null ? wr + '%' : '—'}</td>
      <td style="color:var(--green);font-weight:700;">${wins}</td>
      <td style="color:var(--red);font-weight:700;">${losses}</td>
      <td style="color:var(--cyan);font-family:'JetBrains Mono',monospace;">${avgRR}</td>
      <td style="color:${totalPnl >= 0 ? 'var(--green)' : 'var(--red)'};font-family:'JetBrains Mono',monospace;font-weight:700;">${tagged.length ? (totalPnl >= 0 ? '+' : '') + totalPnl.toFixed(2) + '%' : '—'}</td>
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
    <table style="width:100%;border-collapse:collapse;font-size:13px;">
      <thead><tr style="color:var(--text3);font-size:11px;text-transform:uppercase;letter-spacing:0.5px;">
        <th style="text-align:left;padding:6px 8px;border-bottom:1px solid var(--border);">Tag Combo</th>
        <th style="text-align:center;padding:6px 8px;border-bottom:1px solid var(--border);">Trades</th>
        <th style="text-align:center;padding:6px 8px;border-bottom:1px solid var(--border);">Win Rate</th>
        <th style="text-align:center;padding:6px 8px;border-bottom:1px solid var(--border);">W / L</th>
        <th style="text-align:center;padding:6px 8px;border-bottom:1px solid var(--border);">Avg Max %</th>
        <th style="text-align:center;padding:6px 8px;border-bottom:1px solid var(--border);">P&L</th>
      </tr></thead>
      <tbody>
        ${top.map((c, i) => {
          const wrColor = c.wr === null ? 'var(--text3)' : c.wr >= 50 ? 'var(--green)' : 'var(--red)';
          const pnlColor = c.totalPnl > 0 ? 'var(--green)' : c.totalPnl < 0 ? 'var(--red)' : 'var(--text2)';
          const medalEmoji = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : '';
          const tagChips = c.tags.map(tag => `<span class="tag-chip tag-color-${getTagColorIndex(tag)}" style="font-size:11px;">🏷️ ${esc(tag)}</span>`).join('<span style="color:var(--text3);font-size:11px;margin:0 2px;">+</span>');
          return `<tr style="border-bottom:1px solid var(--border);transition:background .15s;" onmouseover="this.style.background='var(--surface2)'" onmouseout="this.style.background=''">
            <td style="padding:9px 8px;">
              <div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;">
                ${medalEmoji ? `<span style="font-size:14px;margin-right:2px;">${medalEmoji}</span>` : ''}
                ${tagChips}
              </div>
            </td>
            <td style="text-align:center;font-family:'JetBrains Mono',monospace;font-weight:700;color:var(--accent2);padding:9px 8px;">${c.count}</td>
            <td style="text-align:center;font-weight:700;font-family:'JetBrains Mono',monospace;color:${wrColor};padding:9px 8px;">${c.wr !== null ? c.wr + '%' : '—'}</td>
            <td style="text-align:center;padding:9px 8px;"><span style="color:var(--green);font-weight:700;">${c.wins}</span><span style="color:var(--text3);margin:0 3px;">/</span><span style="color:var(--red);font-weight:700;">${c.losses}</span></td>
            <td style="text-align:center;font-family:'JetBrains Mono',monospace;color:var(--cyan);padding:9px 8px;">${c.avgRR || '—'}</td>
            <td style="text-align:center;font-family:'JetBrains Mono',monospace;font-weight:700;color:${pnlColor};padding:9px 8px;">${c.count ? (c.totalPnl >= 0 ? '+' : '') + c.totalPnl.toFixed(2) + '%' : '—'}</td>
          </tr>`;
        }).join('')}
      </tbody>
    </table>
  `;
}
