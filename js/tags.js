// ============================================================
// TAG SYSTEM
// ============================================================

// -- Global tag registry (all tags ever used) --
function getAllTags() {
  const t = safeJsonParse('tp_all_tags', []);
  return Array.isArray(t) ? t : [];
}
function saveAllTags(tags) {
  Persist.set('tp_all_tags', JSON.stringify([...new Set(tags)])); Persist.touch();
}
function ensureTagExists(tag) {
  const tags = getAllTags();
  if (!tags.includes(tag)) { tags.push(tag); saveAllTags(tags); }
}
async function deleteGlobalTag(tag) {
  // Remove from registry
  const tags = getAllTags().filter(t => t !== tag);
  saveAllTags(tags);
  // Remove from all trades (remember which ones changed so the cloud copy can be updated)
  const changed = [];
  accounts.forEach(ac => {
    (ac.trades || []).forEach(t => {
      if (t.tags && t.tags.includes(tag)) { t.tags = t.tags.filter(x => x !== tag); changed.push({ t, accountId: ac.id }); }
    });
  });
  activeFilterTags.delete(tag);
  saveAccounts();
  if (currentPage === 'tagfilter') renderTagFilterPage();
  else renderGlobalTagChips();
  // Cloud: delete the tag row and re-save the affected trades (otherwise the tag comes back on pull)
  await autoDelete('tags', tag);
  if (supabaseClient && changed.length) {
    try {
      const rows = [];
      for (const { t, accountId } of changed) rows.push(tradeToRow(t, accountId, await serializeImagesInCharts(t.charts)));
      await upsertChunks('trades', rows, 100);
      markSynced('trades', rows.map(r => r.id));
    } catch (e) { console.error('Tag cleanup trade sync error:', e); }
  }
}
function addGlobalTag() {
  const input = document.getElementById('new-tag-input');
  const val = input.value.trim();
  if (!val) return;
  ensureTagExists(val);
  input.value = '';
  renderGlobalTagChips();
  renderFilterTagButtons();
  renderInlineTagPicker();
  if (supabaseClient) syncTagsToSupabase([val]);
  showToast('🏷️ Tag "' + val + '" added');
}

// Tag color index — stable per tag name
const _tagColorCache = {};
function getTagColorIndex(tag) {
  if (_tagColorCache[tag] !== undefined) return _tagColorCache[tag];
  let h = 0; for (let i = 0; i < tag.length; i++) h = (h * 31 + tag.charCodeAt(i)) >>> 0;
  _tagColorCache[tag] = h % 10;
  return _tagColorCache[tag];
}

// -- Inline trade form tags --
let _inlineTags = [];
function getInlineTradeTags() { return [..._inlineTags]; }

// Renders the quick-pick chip row under the inline trade form
function renderInlineTagPicker() {
  const tags = getAllTags();
  const quickWrap = document.getElementById('it-tag-quick-chips');
  const selWrap = document.getElementById('it-selected-tags');
  if (!quickWrap) return;

  // Selected chips (active tags)
  if (selWrap) {
    selWrap.innerHTML = '';
    if (_inlineTags.length) {
      selWrap.style.display = 'flex';
      _inlineTags.forEach(tag => {
        const chip = document.createElement('span');
        chip.className = `tag-chip tag-color-${getTagColorIndex(tag)}`;
        chip.style.cursor = 'pointer';
        chip.title = 'Remove';
        chip.appendChild(document.createTextNode(tag + ' '));
        const x = document.createElement('span');
        x.className = 'tag-chip-remove';
        x.textContent = '✕';
        x.addEventListener('click', (e) => { e.stopPropagation(); removeInlineTag(tag); });
        chip.appendChild(x);
        selWrap.appendChild(chip);
      });
    } else {
      selWrap.style.display = 'none';
    }
  }

  // Available tag chips
  quickWrap.innerHTML = '';
  if (!tags.length) {
    quickWrap.innerHTML = '<span style="font-size:11px;color:var(--text3);">No tags yet — add them in Tag Filter page</span>';
    return;
  }
  tags.forEach(tag => {
    const isActive = _inlineTags.includes(tag);
    const chip = document.createElement('span');
    chip.className = `tag-chip tag-color-${getTagColorIndex(tag)}`;
    chip.style.cursor = 'pointer';
    chip.style.opacity = isActive ? '0.35' : '1';
    chip.style.transition = 'opacity .15s, transform .1s';
    chip.title = isActive ? 'Already added' : 'Click to add';
    chip.textContent = (isActive ? '✓ ' : '+ ') + tag;
    if (!isActive) {
      chip.addEventListener('click', () => {
        _inlineTags.push(tag);
        renderInlineTagPicker();
      });
      chip.addEventListener('mouseenter', () => chip.style.transform = 'scale(1.06)');
      chip.addEventListener('mouseleave', () => chip.style.transform = '');
    }
    quickWrap.appendChild(chip);
  });
}
function clearTagInput(scope) {
  if (scope === 'it') { _inlineTags = []; renderInlineTagPicker(); }
  if (scope === 'modal') { _modalTags = []; _renderTagChips('modal-tag-wrap', _modalTags, removeModalTag); }
}
function removeInlineTag(tag) {
  _inlineTags = _inlineTags.filter(t => t !== tag);
  renderInlineTagPicker();
}

// -- Modal trade form tags --
let _modalTags = [];
function getModalTradeTags() { return [..._modalTags]; }
function setModalTradeTags(tags) { _modalTags = [...tags]; _renderTagChips('modal-tag-wrap', _modalTags, removeModalTag); }
function removeModalTag(tag) {
  _modalTags = _modalTags.filter(t => t !== tag);
  _renderTagChips('modal-tag-wrap', _modalTags, removeModalTag);
}
function renderModalTagSuggestions() {
  const wrap = document.getElementById('modal-tag-suggestions');
  if (!wrap) return;
  const tags = getAllTags();
  wrap.innerHTML = tags.length
    ? tags.map(tag => `<span class="tag-chip tag-color-${getTagColorIndex(tag)}" style="cursor:pointer;" onclick="addSuggestedTag(${jsAttr(tag)})">+ ${esc(tag)}</span>`).join('')
    : '<span style="font-size:12px;color:var(--text3);">No tags yet — type above to create one</span>';
}
function addSuggestedTag(tag) {
  if (!_modalTags.includes(tag)) { _modalTags.push(tag); _renderTagChips('modal-tag-wrap', _modalTags, removeModalTag); }
}

// -- Shared chip renderer --
function _renderTagChips(wrapId, tags, removeFn) {
  const wrap = document.getElementById(wrapId);
  if (!wrap) return;
  wrap.querySelectorAll('.tag-chip').forEach(el => el.remove());
  const input = wrap.querySelector('input');
  tags.forEach(tag => {
    const chip = document.createElement('span');
    chip.className = `tag-chip tag-color-${getTagColorIndex(tag)}`;
    chip.appendChild(document.createTextNode(tag + ' '));
    const btn = document.createElement('span');
    btn.className = 'tag-chip-remove';
    btn.textContent = '✕';
    btn.addEventListener('click', (e) => { e.stopPropagation(); removeFn(tag); });
    chip.appendChild(btn);
    wrap.insertBefore(chip, input);
  });
}

function handleTagInputKey(e, scope) {
  if (e.key === 'Enter' || e.key === ',') {
    e.preventDefault();
    const val = e.target.value.trim().replace(/,$/, '');
    if (!val) return;
    ensureTagExists(val);
    if (scope === 'it') {
      if (!_inlineTags.includes(val)) { _inlineTags.push(val); renderInlineTagPicker(); }
    } else if (scope === 'modal') {
      if (!_modalTags.includes(val)) { _modalTags.push(val); _renderTagChips('modal-tag-wrap', _modalTags, removeModalTag); }
      renderModalTagSuggestions();
    }
    e.target.value = '';
  }
  if (e.key === 'Backspace' && e.target.value === '') {
    if (scope === 'it' && _inlineTags.length) { _inlineTags.pop(); renderInlineTagPicker(); }
    if (scope === 'modal' && _modalTags.length) { _modalTags.pop(); _renderTagChips('modal-tag-wrap', _modalTags, removeModalTag); }
  }
}
