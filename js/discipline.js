// ============================================================
// DISCIPLINE & PSYCHOLOGY — Pre-Trade Checklist, Strategy Playbook
// Rules, Rule Adherence Scoring & Emotion Tag Tracker
// ============================================================

const CUSTOM_EMOTIONS_KEY = 'tp_custom_emotions';

const DEFAULT_CHECKLIST_RULES = [
  { id: 'rule_htf', text: 'Aligned with higher-timeframe bias', required: true },
  { id: 'rule_level', text: 'Price at planned key level / POI', required: true },
  { id: 'rule_stop', text: 'Defined invalidation & stop loss set', required: true },
  { id: 'rule_rr', text: 'Minimum risk-to-reward met', required: false },
  { id: 'rule_news', text: 'No conflicting high-impact news', required: false }
];

const DEFAULT_EMOTIONS = [
  { label: 'Calm', group: 'constructive' },
  { label: 'Disciplined', group: 'constructive' },
  { label: 'Patient', group: 'constructive' },
  { label: 'Focused', group: 'constructive' },
  { label: 'Confident', group: 'constructive' },
  { label: 'FOMO', group: 'risk' },
  { label: 'Impatient', group: 'risk' },
  { label: 'Revenge', group: 'risk' },
  { label: 'Hesitant', group: 'risk' },
  { label: 'Anxious', group: 'risk' },
  { label: 'Overconfident', group: 'risk' }
];

// ── Custom emotions storage ─────────────────────────────────
function getCustomEmotions() {
  const raw = safeJsonParse(CUSTOM_EMOTIONS_KEY, []);
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(item => item && typeof item.label === 'string' && item.label.trim())
    .map(item => ({
      label: item.label.trim(),
      group: item.group === 'risk' ? 'risk' : 'constructive',
      custom: true
    }));
}

function saveCustomEmotions(list) {
  const clean = list.map(item => ({
    label: String(item.label).trim(),
    group: item.group === 'risk' ? 'risk' : 'constructive'
  }));
  Persist.setJson(CUSTOM_EMOTIONS_KEY, clean);
  Persist.touch();
}

function getAllEmotions() {
  const seen = new Set();
  const out = [];
  DEFAULT_EMOTIONS.forEach(item => {
    seen.add(item.label.toLowerCase());
    out.push({ label: item.label, group: item.group, custom: false });
  });
  getCustomEmotions().forEach(item => {
    const key = item.label.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(item);
    }
  });
  return out;
}

function getEmotionGroup(label) {
  const key = String(label || '').trim().toLowerCase();
  const match = getAllEmotions().find(e => e.label.toLowerCase() === key);
  return match ? match.group : 'constructive';
}

function addCustomEmotion(scope) {
  const input = document.getElementById(scope + '-custom-emo-input');
  const groupSel = document.getElementById(scope + '-custom-emo-group');
  if (!input) return;
  const label = input.value.trim().slice(0, 28);
  const group = groupSel && groupSel.value === 'risk' ? 'risk' : 'constructive';
  if (!label) { input.focus(); return; }
  const all = getAllEmotions();
  const existing = all.find(e => e.label.toLowerCase() === label.toLowerCase());
  if (!existing) {
    const custom = getCustomEmotions();
    custom.push({ label, group });
    saveCustomEmotions(custom);
  }
  const finalLabel = existing ? existing.label : label;
  if (scope === 'it') {
    inlineSelectedEmotions.add(finalLabel);
    renderInlineEmotionPicker();
  } else if (scope === 'modal') {
    modalSelectedEmotions.add(finalLabel);
    renderModalEmotionPicker();
  }
  if (typeof renderTagFilterPage === 'function' && currentPage === 'tagfilter') renderTagFilterPage();
  input.value = '';
  const row = document.getElementById(scope + '-custom-emo-row');
  if (row) row.classList.remove('open');
  showToast(existing ? `Selected "${finalLabel}"` : `Added mindset tag "${finalLabel}"`);
}

function deleteCustomEmotion(label, event) {
  if (event) event.stopPropagation();
  const key = String(label || '').trim().toLowerCase();
  const next = getCustomEmotions().filter(e => e.label.toLowerCase() !== key);
  saveCustomEmotions(next);
  inlineSelectedEmotions.delete(label);
  modalSelectedEmotions.delete(label);
  renderInlineEmotionPicker();
  renderModalEmotionPicker();
  if (typeof renderTagFilterPage === 'function' && currentPage === 'tagfilter') renderTagFilterPage();
  showToast(`Removed "${label}"`);
}

function toggleCustomEmotionAdder(scope) {
  const row = document.getElementById(scope + '-custom-emo-row');
  if (!row) return;
  const isOpen = row.classList.toggle('open');
  if (isOpen) {
    const inp = document.getElementById(scope + '-custom-emo-input');
    if (inp) setTimeout(() => inp.focus(), 20);
  }
}

// ── Strategy playbook rules ─────────────────────────────────
function cloneDefaultRules() {
  return DEFAULT_CHECKLIST_RULES.map(r => ({ id: r.id, text: r.text, required: !!r.required }));
}

function getStrategyRules(strategy) {
  const ac = strategy || getCurrentAccount();
  if (!ac) return cloneDefaultRules();
  if (Array.isArray(ac.checklistRules)) {
    return ac.checklistRules
      .filter(r => r && typeof r.text === 'string' && r.text.trim())
      .map(r => ({ id: String(r.id || newId('rule')), text: r.text.trim(), required: !!r.required }));
  }
  return cloneDefaultRules();
}

function saveStrategyRules(rules) {
  const ac = getCurrentAccount();
  if (!ac) return;
  ac.checklistRules = rules.map(r => ({
    id: String(r.id || newId('rule')),
    text: String(r.text || '').trim(),
    required: !!r.required
  })).filter(r => r.text);
  saveAccounts();
  renderInlineChecklist();
  renderRulesEditorList();
}

// ── Adherence tier helper ───────────────────────────────────
function getAdherenceTier(score, missedRequired) {
  if (score === null || score === undefined || isNaN(score)) return 'none';
  if (score >= 80 && !missedRequired) return 'high';
  if (score >= 50) return 'mid';
  return 'low';
}

function formatDisciplineMeta(trade) {
  const parts = [];
  const cl = trade && trade.checklist;
  if (cl && cl.score !== null && cl.score !== undefined && !isNaN(cl.score) && cl.total > 0) {
    const tier = getAdherenceTier(cl.score, cl.missedRequired);
    const reqNote = cl.missedRequired ? ' · missed req' : '';
    const title = `${cl.passed}/${cl.total} playbook rules checked${cl.missedRequired ? ' (required rule missed)' : ''}`;
    parts.push(`<span class="disc-score disc-${tier}" title="${esc(title)}">${cl.score}% rules${reqNote}</span>`);
  }
  if (trade && Array.isArray(trade.emotions) && trade.emotions.length) {
    const hasRisk = trade.emotions.some(e => getEmotionGroup(e) === 'risk');
    const clean = trade.emotions.map(e => esc(e)).join(', ');
    parts.push(`<span class="disc-emotions${hasRisk ? ' has-risk' : ''}">${clean}</span>`);
  }
  return parts;
}

// ── Inline Journal Checklist & Emotions State ───────────────
let inlineChecklistChecked = new Set();
let inlineChecklistTouched = false;
let inlineSelectedEmotions = new Set();

function resetInlineDisciplineState() {
  inlineChecklistChecked = new Set();
  inlineChecklistTouched = false;
  inlineSelectedEmotions = new Set();
  renderInlineChecklist();
  renderInlineEmotionPicker();
}

function buildInlineChecklistItems() {
  return getStrategyRules().map(rule => ({
    id: rule.id,
    text: rule.text,
    required: !!rule.required,
    checked: inlineChecklistChecked.has(rule.id)
  }));
}

function getInlineChecklistSnapshot() {
  const items = buildInlineChecklistItems();
  if (!items.length || !inlineChecklistTouched) return null;
  const stats = Stats.calcChecklistScore(items);
  return {
    score: stats.score,
    passed: stats.passed,
    total: stats.total,
    missedRequired: stats.missedRequired,
    items
  };
}

function getInlineSelectedEmotions() {
  return [...inlineSelectedEmotions];
}

function toggleInlineRule(ruleId) {
  if (inlineChecklistChecked.has(ruleId)) inlineChecklistChecked.delete(ruleId);
  else inlineChecklistChecked.add(ruleId);
  inlineChecklistTouched = true;
  renderInlineChecklist();
}

function checkAllInlineRules() {
  const rules = getStrategyRules();
  rules.forEach(r => inlineChecklistChecked.add(r.id));
  inlineChecklistTouched = rules.length > 0;
  renderInlineChecklist();
}

function clearInlineRules() {
  inlineChecklistChecked.clear();
  inlineChecklistTouched = false;
  renderInlineChecklist();
}

function markInlineZeroAdherence() {
  inlineChecklistChecked.clear();
  inlineChecklistTouched = true;
  renderInlineChecklist();
}

function renderInlineChecklist() {
  const listEl = document.getElementById('it-checklist-list');
  const scoreEl = document.getElementById('it-checklist-score');
  const barEl = document.getElementById('it-checklist-bar');
  if (!listEl) return;

  const rules = getStrategyRules();
  // Drop stale checked IDs that no longer exist in current strategy
  const validIds = new Set(rules.map(r => r.id));
  [...inlineChecklistChecked].forEach(id => { if (!validIds.has(id)) inlineChecklistChecked.delete(id); });

  if (!rules.length) {
    listEl.innerHTML = `<div class="checklist-empty">No playbook rules for this strategy. <button type="button" class="checklist-link-btn" onclick="openRulesEditorModal()">Add rules</button></div>`;
    if (scoreEl) { scoreEl.textContent = 'No rules'; scoreEl.className = 'checklist-score disc-none'; }
    if (barEl) { barEl.style.width = '0%'; barEl.className = 'checklist-bar-fill'; }
    return;
  }

  const items = buildInlineChecklistItems();
  const stats = Stats.calcChecklistScore(items);
  const tier = inlineChecklistTouched ? getAdherenceTier(stats.score, stats.missedRequired) : 'none';

  if (scoreEl) {
    if (!inlineChecklistTouched) {
      scoreEl.textContent = `0 / ${stats.total} · Unscored`;
      scoreEl.className = 'checklist-score disc-none';
    } else {
      scoreEl.textContent = `${stats.passed} / ${stats.total} · ${stats.score}%${stats.missedRequired ? ' · Req missed' : ''}`;
      scoreEl.className = `checklist-score disc-${tier}`;
    }
  }
  if (barEl) {
    barEl.style.width = inlineChecklistTouched ? stats.score + '%' : '0%';
    barEl.className = 'checklist-bar-fill' + (inlineChecklistTouched ? ` tier-${tier}` : '');
  }

  listEl.innerHTML = items.map(item => `
    <label class="checklist-row${item.checked ? ' is-checked' : ''}">
      <input type="checkbox" ${item.checked ? 'checked' : ''} onchange="toggleInlineRule(${jsAttr(item.id)})">
      <span class="checklist-row-text">${esc(item.text)}</span>
      ${item.required ? '<span class="checklist-req-tag" title="Required rule">REQ</span>' : ''}
    </label>
  `).join('');
}

function toggleInlineEmotion(label) {
  if (inlineSelectedEmotions.has(label)) inlineSelectedEmotions.delete(label);
  else inlineSelectedEmotions.add(label);
  renderInlineEmotionPicker();
}

function renderEmotionPickerInto(containerId, selectedSet, scope) {
  const wrap = document.getElementById(containerId);
  if (!wrap) return;
  const all = getAllEmotions();
  const constructive = all.filter(e => e.group === 'constructive');
  const risk = all.filter(e => e.group === 'risk');
  const toggleFn = scope === 'modal' ? 'toggleModalEmotion' : 'toggleInlineEmotion';

  const renderGroup = (title, kind, items) => `
    <div class="emotion-group">
      <span class="emotion-group-label emotion-group-${kind}">${title}</span>
      <div class="emotion-btn-row">
        ${items.map(e => {
          const active = selectedSet.has(e.label);
          return `<button type="button" class="emotion-btn emotion-${kind}${active ? ' active' : ''}" aria-pressed="${active ? 'true' : 'false'}" onclick="${toggleFn}(${jsAttr(e.label)})">
            <span>${esc(e.label)}</span>
            ${e.custom ? `<span class="emotion-del" title="Remove custom tag" onclick="deleteCustomEmotion(${jsAttr(e.label)}, event)">×</span>` : ''}
          </button>`;
        }).join('')}
      </div>
    </div>
  `;

  wrap.innerHTML = renderGroup('Constructive', 'constructive', constructive) + renderGroup('Risk', 'risk', risk);
}

function renderInlineEmotionPicker() {
  renderEmotionPickerInto('it-emotions-grid', inlineSelectedEmotions, 'it');
}

// ── Trade Modal Checklist & Emotions State ──────────────────
let modalChecklistItems = [];
let modalChecklistScored = false;
let modalSelectedEmotions = new Set();

function loadModalDiscipline(trade) {
  modalSelectedEmotions = new Set(trade && Array.isArray(trade.emotions) ? trade.emotions : []);
  if (trade && trade.checklist && Array.isArray(trade.checklist.items) && trade.checklist.items.length) {
    modalChecklistItems = trade.checklist.items.map(it => ({
      id: String(it.id || newId('rule')),
      text: String(it.text || ''),
      required: !!it.required,
      checked: !!it.checked
    }));
    modalChecklistScored = true;
  } else {
    modalChecklistItems = getStrategyRules().map(r => ({
      id: r.id,
      text: r.text,
      required: !!r.required,
      checked: false
    }));
    modalChecklistScored = false;
  }
  const addRow = document.getElementById('modal-custom-emo-row');
  if (addRow) addRow.classList.remove('open');
  renderModalChecklist();
  renderModalEmotionPicker();
}

function toggleModalRule(index) {
  if (!modalChecklistItems[index]) return;
  modalChecklistItems[index].checked = !modalChecklistItems[index].checked;
  modalChecklistScored = true;
  renderModalChecklist();
}

function checkAllModalRules() {
  modalChecklistItems.forEach(it => { it.checked = true; });
  modalChecklistScored = modalChecklistItems.length > 0;
  renderModalChecklist();
}

function clearModalRules() {
  modalChecklistItems.forEach(it => { it.checked = false; });
  modalChecklistScored = false;
  renderModalChecklist();
}

function markModalZeroAdherence() {
  modalChecklistItems.forEach(it => { it.checked = false; });
  modalChecklistScored = modalChecklistItems.length > 0;
  renderModalChecklist();
}

function getModalChecklistSnapshot() {
  if (!modalChecklistScored || !modalChecklistItems.length) return null;
  const stats = Stats.calcChecklistScore(modalChecklistItems);
  return {
    score: stats.score,
    passed: stats.passed,
    total: stats.total,
    missedRequired: stats.missedRequired,
    items: modalChecklistItems.map(it => ({ ...it }))
  };
}

function getModalSelectedEmotions() {
  return [...modalSelectedEmotions];
}

function toggleModalEmotion(label) {
  if (modalSelectedEmotions.has(label)) modalSelectedEmotions.delete(label);
  else modalSelectedEmotions.add(label);
  renderModalEmotionPicker();
}

function renderModalChecklist() {
  const listEl = document.getElementById('modal-checklist-list');
  const scoreEl = document.getElementById('modal-checklist-score');
  const barEl = document.getElementById('modal-checklist-bar');
  if (!listEl) return;

  if (!modalChecklistItems.length) {
    listEl.innerHTML = `<div class="checklist-empty">No playbook rules configured for this strategy.</div>`;
    if (scoreEl) { scoreEl.textContent = 'No rules'; scoreEl.className = 'checklist-score disc-none'; }
    if (barEl) { barEl.style.width = '0%'; barEl.className = 'checklist-bar-fill'; }
    return;
  }

  const stats = Stats.calcChecklistScore(modalChecklistItems);
  const tier = modalChecklistScored ? getAdherenceTier(stats.score, stats.missedRequired) : 'none';

  if (scoreEl) {
    if (!modalChecklistScored) {
      scoreEl.textContent = `0 / ${stats.total} · Unscored`;
      scoreEl.className = 'checklist-score disc-none';
    } else {
      scoreEl.textContent = `${stats.passed} / ${stats.total} · ${stats.score}%${stats.missedRequired ? ' · Req missed' : ''}`;
      scoreEl.className = `checklist-score disc-${tier}`;
    }
  }
  if (barEl) {
    barEl.style.width = modalChecklistScored ? stats.score + '%' : '0%';
    barEl.className = 'checklist-bar-fill' + (modalChecklistScored ? ` tier-${tier}` : '');
  }

  listEl.innerHTML = modalChecklistItems.map((item, idx) => `
    <label class="checklist-row${item.checked ? ' is-checked' : ''}">
      <input type="checkbox" ${item.checked ? 'checked' : ''} onchange="toggleModalRule(${idx})">
      <span class="checklist-row-text">${esc(item.text)}</span>
      ${item.required ? '<span class="checklist-req-tag" title="Required rule">REQ</span>' : ''}
    </label>
  `).join('');
}

function renderModalEmotionPicker() {
  renderEmotionPickerInto('modal-emotions-grid', modalSelectedEmotions, 'modal');
}

// ── Playbook Rules Editor Modal ─────────────────────────────
function openRulesEditorModal() {
  const ac = getCurrentAccount();
  const sub = document.getElementById('rules-modal-subtitle');
  if (sub && ac) sub.textContent = `Active strategy: ${ac.name}`;
  renderRulesEditorList();
  safeClass('checklist-rules-modal', 'add', 'open');
  const inp = document.getElementById('new-rule-text');
  if (inp) setTimeout(() => inp.focus(), 40);
}

function closeRulesEditorModal() {
  safeClass('checklist-rules-modal', 'remove', 'open');
}

function renderRulesEditorList() {
  const list = document.getElementById('rules-editor-list');
  if (!list) return;
  const rules = getStrategyRules();
  if (!rules.length) {
    list.innerHTML = `<div class="checklist-empty" style="padding:18px;text-align:center;">No rules yet. Add your first pre-trade rule below or restore defaults.</div>`;
    return;
  }
  const upIcon = typeof icon === 'function' ? icon('chevronUp', 13) : '↑';
  const downIcon = typeof icon === 'function' ? icon('chevronDown', 13) : '↓';
  const trashIcon = typeof icon === 'function' ? icon('trash', 13) : '✕';

  list.innerHTML = rules.map((r, i) => `
    <div class="rules-editor-row">
      <input type="text" class="jnl-input rules-editor-input" value="${esc(r.text)}" onchange="updateStrategyRuleText(${i}, this.value)" aria-label="Rule text">
      <label class="rules-req-toggle" title="Mark rule as required">
        <input type="checkbox" ${r.required ? 'checked' : ''} onchange="toggleStrategyRuleRequired(${i})">
        <span>Req</span>
      </label>
      <div class="rules-editor-actions">
        <button type="button" class="action-btn" onclick="moveStrategyRule(${i}, -1)" ${i === 0 ? 'disabled' : ''} title="Move up" aria-label="Move rule up">${upIcon}</button>
        <button type="button" class="action-btn" onclick="moveStrategyRule(${i}, 1)" ${i === rules.length - 1 ? 'disabled' : ''} title="Move down" aria-label="Move rule down">${downIcon}</button>
        <button type="button" class="action-btn danger" onclick="deleteStrategyRule(${i})" title="Delete rule" aria-label="Delete rule">${trashIcon}</button>
      </div>
    </div>
  `).join('');
}

function addStrategyRule() {
  const input = document.getElementById('new-rule-text');
  const reqEl = document.getElementById('new-rule-required');
  if (!input) return;
  const text = input.value.trim();
  if (!text) { input.focus(); return; }
  const rules = getStrategyRules();
  rules.push({ id: newId('rule'), text, required: !!(reqEl && reqEl.checked) });
  saveStrategyRules(rules);
  input.value = '';
  if (reqEl) reqEl.checked = false;
  input.focus();
  showToast('Rule added to playbook');
}

function updateStrategyRuleText(index, value) {
  const rules = getStrategyRules();
  if (!rules[index]) return;
  const clean = String(value || '').trim();
  if (!clean) { renderRulesEditorList(); return; }
  rules[index].text = clean;
  saveStrategyRules(rules);
}

function toggleStrategyRuleRequired(index) {
  const rules = getStrategyRules();
  if (!rules[index]) return;
  rules[index].required = !rules[index].required;
  saveStrategyRules(rules);
}

function moveStrategyRule(index, dir) {
  const rules = getStrategyRules();
  const nextIdx = index + dir;
  if (nextIdx < 0 || nextIdx >= rules.length) return;
  const tmp = rules[index];
  rules[index] = rules[nextIdx];
  rules[nextIdx] = tmp;
  saveStrategyRules(rules);
}

function deleteStrategyRule(index) {
  const rules = getStrategyRules();
  if (!rules[index]) return;
  rules.splice(index, 1);
  saveStrategyRules(rules);
}

function resetStrategyRules() {
  saveStrategyRules(cloneDefaultRules());
  showToast('Restored default playbook rules');
}
