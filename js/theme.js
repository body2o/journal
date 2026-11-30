const THEME_PRESETS = [
  { name: '🌑 Obsidian', vars: { '--bg':'#060810','--surface':'#0d1017','--surface2':'#131824','--surface3':'#1a2030','--border':'#1e2535','--border2':'#273044','--text':'#e8eeff','--text2':'#7a88aa','--text3':'#445069','--accent':'#4f8cff','--accent2':'#7aaeff','--green':'#00d68f','--red':'#ff4d6a','--yellow':'#fbbf24','--cyan':'#22d3ee','--purple':'#a78bfa','--notes-font-size':'16px' } },
  { name: '🌊 Abyss', vars: { '--bg':'#020c14','--surface':'#051525','--surface2':'#0a1e30','--surface3':'#0f2740','--border':'#12304d','--border2':'#1a3d5c','--text':'#d6eeff','--text2':'#5a8fb0','--text3':'#2e5a78','--accent':'#00b4d8','--accent2':'#48cae4','--green':'#06d6a0','--red':'#ef476f','--yellow':'#ffd166','--cyan':'#90e0ef','--purple':'#b5a1ff','--notes-font-size':'16px' } },
  { name: '🌿 Emerald', vars: { '--bg':'#020d08','--surface':'#071510','--surface2':'#0c1e16','--surface3':'#11271e','--border':'#163020','--border2':'#1e4028','--text':'#d4f5e2','--text2':'#4d9966','--text3':'#2a5a3a','--accent':'#00d68f','--accent2':'#2ecc8f','--green':'#00f0a0','--red':'#ff5c6e','--yellow':'#f4e04d','--cyan':'#22d3ee','--purple':'#b06aff','--notes-font-size':'16px' } },
  { name: '🔴 Crimson', vars: { '--bg':'#0d0205','--surface':'#160409','--surface2':'#1e060e','--surface3':'#280a14','--border':'#350d18','--border2':'#44111f','--text':'#ffe8ec','--text2':'#b05468','--text3':'#6a2a36','--accent':'#ff4d6a','--accent2':'#ff7a90','--green':'#06d6a0','--red':'#ff2244','--yellow':'#fbbf24','--cyan':'#22d3ee','--purple':'#c084fc','--notes-font-size':'16px' } },
  { name: '🌸 Sakura', vars: { '--bg':'#0d060c','--surface':'#160e14','--surface2':'#1e131c','--surface3':'#261a24','--border':'#30202e','--border2':'#3d2a3a','--text':'#fce8f8','--text2':'#b07898','--text3':'#6a4860','--accent':'#ec4899','--accent2':'#f472b6','--green':'#10b981','--red':'#f43f5e','--yellow':'#fbbf24','--cyan':'#22d3ee','--purple':'#d8b4fe','--notes-font-size':'16px' } },
  { name: '🌙 Nebula', vars: { '--bg':'#080610','--surface':'#100c1e','--surface2':'#16112a','--surface3':'#1c1636','--border':'#241e44','--border2':'#2e2658','--text':'#ede8ff','--text2':'#7b6eb0','--text3':'#463d6a','--accent':'#a78bfa','--accent2':'#c4b5fd','--green':'#34d399','--red':'#f87171','--yellow':'#fbbf24','--cyan':'#67e8f9','--purple':'#e879f9','--notes-font-size':'16px' } },
  { name: '🏜️ Desert', vars: { '--bg':'#0e0a04','--surface':'#1a1208','--surface2':'#22180c','--surface3':'#2c2010','--border':'#3a2c14','--border2':'#4a3818','--text':'#fff0d4','--text2':'#b09060','--text3':'#6a5430','--accent':'#f59e0b','--accent2':'#fbbf24','--green':'#10b981','--red':'#ef4444','--yellow':'#fde68a','--cyan':'#67e8f9','--purple':'#c084fc','--notes-font-size':'16px' } },
  { name: '🖥️ Terminal', vars: { '--bg':'#000000','--surface':'#0a0a0a','--surface2':'#111111','--surface3':'#1a1a1a','--border':'#222222','--border2':'#2e2e2e','--text':'#00ff41','--text2':'#00cc33','--text3':'#007a1f','--accent':'#00ff41','--accent2':'#33ff66','--green':'#00ff41','--red':'#ff3333','--yellow':'#ffff00','--cyan':'#00ffff','--purple':'#cc00ff','--notes-font-size':'16px' } },
  { name: '🌤️ Slate', vars: { '--bg':'#0f172a','--surface':'#1e293b','--surface2':'#253147','--surface3':'#2d3c55','--border':'#334155','--border2':'#3d4f68','--text':'#e2e8f0','--text2':'#94a3b8','--text3':'#5a7394','--accent':'#38bdf8','--accent2':'#7dd3fc','--green':'#4ade80','--red':'#f87171','--yellow':'#facc15','--cyan':'#67e8f9','--purple':'#c084fc','--notes-font-size':'16px' } },
  { name: '☕ Mocha', vars: { '--bg':'#0c0906','--surface':'#1a1410','--surface2':'#221c16','--surface3':'#2c241c','--border':'#3a3028','--border2':'#4a3e34','--text':'#f5e6d0','--text2':'#9a7c60','--text3':'#5a4438','--accent':'#d4845a','--accent2':'#e8a882','--green':'#6abf69','--red':'#e06060','--yellow':'#d4a843','--cyan':'#7ec8d0','--purple':'#9f7ec8','--notes-font-size':'16px' } }
];
const THEME_VARS = [
  {key:'--bg',label:'Background'},{key:'--surface',label:'Surface'},{key:'--surface2',label:'Surface 2'},{key:'--surface3',label:'Surface 3'},
  {key:'--border',label:'Border'},{key:'--border2',label:'Border 2'},{key:'--text',label:'Text'},{key:'--text2',label:'Text Muted'},
  {key:'--text3',label:'Text Dim'},{key:'--accent',label:'Accent'},{key:'--accent2',label:'Accent Light'},
  {key:'--green',label:'Win / Profit'},{key:'--red',label:'Loss'},{key:'--yellow',label:'Yellow'},
  {key:'--cyan',label:'Cyan'},{key:'--purple',label:'Purple'},{key:'--notes-font-size',label:'Notes Font Size'}
];

function _toHex6(c) {
  if (!c) return '#000000';
  c = c.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(c)) return c.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(c)) return '#' + c[1] + c[1] + c[2] + c[2] + c[3] + c[3];
  return rgbToHexFromStr(c);
}

function getCssVar(key) { return getComputedStyle(document.documentElement).getPropertyValue(key).trim(); }
function applyTheme(vars, animate=true) { 
  const root=document.documentElement; 
  if (animate) { document.body.style.transition='background 0.5s,color 0.4s'; setTimeout(()=>document.body.style.transition='',600); } 
  Object.entries(vars).forEach(([k,v])=> {
    root.style.setProperty(k,v);
    // Update slider if exists
    if (k === '--notes-font-size') {
      const slider = document.getElementById('notesFontSizeSlider');
      const valSpan = document.getElementById('notesFontSizeVal');
      if (slider) slider.value = parseInt(v);
      if (valSpan) valSpan.textContent = v;
    }
  });
  const acc=vars['--accent']||getCssVar('--accent'); 
  if (acc&&acc.startsWith('#')) {
    const hex = _toHex6(acc);
    const r=parseInt(hex.slice(1,3),16),g=parseInt(hex.slice(3,5),16),b=parseInt(hex.slice(5,7),16);
    root.style.setProperty('--accent-glow',`rgba(${r},${g},${b},0.28)`);
    root.style.setProperty('--glow',`0 0 30px rgba(${r},${g},${b},0.18)`);
  } 


}
function updateNotesFontSize(val) {
  const px = val + 'px';
  document.documentElement.style.setProperty('--notes-font-size', px);
  document.getElementById('notesFontSizeVal').textContent = px;
  saveCurrentTheme();
}
function resetTheme() {
  applyTheme(THEME_PRESETS[0].vars);
  Persist.set('tp_theme', JSON.stringify(THEME_PRESETS[0].vars));
  Persist.set('tp_theme_name', THEME_PRESETS[0].name);
  try { localStorage.removeItem('tp_effect_override'); } catch (e) {}
  _currentFxIdx = -1;
  syncPickerSwatches();
  if (_fxEnabled && window.applyThemeEffect) window.applyThemeEffect(THEME_PRESETS[0].name);
}
function loadSavedTheme() { 
  const saved=localStorage.getItem('tp_theme'); 
  if (saved) { 
    try { 
      const theme = JSON.parse(saved);
      applyTheme(theme, false);
      if (theme['--notes-font-size']) {
        const slider = document.getElementById('notesFontSizeSlider');
        const valSpan = document.getElementById('notesFontSizeVal');
        if (slider) slider.value = parseInt(theme['--notes-font-size']);
        if (valSpan) valSpan.textContent = theme['--notes-font-size'];
      }
    } catch(e){} 
  } 
  // Restore effect (only if enabled)
  const savedName = localStorage.getItem('tp_theme_name') || localStorage.getItem('tp_effect_override');
  const fxEnabled = localStorage.getItem('tp_fx_enabled') !== '0';
  _fxEnabled = fxEnabled;
  if (savedName && fxEnabled && window.applyThemeEffect) {
    window.applyThemeEffect(savedName);
  }
  // Update toggle button
  const btn = document.getElementById('fxToggleBtn');
  if (btn) btn.textContent = fxEnabled ? '✅ On' : '⛔ Off';
}
function toggleThemePanel() { const panel=document.getElementById('themePanel'); if (!panel) return; panel.classList.toggle('open'); document.getElementById('bgPanel')?.classList.remove('open'); if (panel.classList.contains('open')) buildThemePanel(); }
document.addEventListener('click', e => { const wrap=document.querySelector('.theme-panel-wrap'); const panel=document.getElementById('themePanel'); if (panel&&wrap&&!wrap.contains(e.target)) panel.classList.remove('open'); const bgWrap=document.querySelector('.bg-panel-wrap'); const bgP=document.getElementById('bgPanel'); if (bgP&&bgWrap&&!bgWrap.contains(e.target)) bgP.classList.remove('open'); });
function buildThemePanel() { 
  const presetsEl=document.getElementById('themePresets'); 
  if (presetsEl&&!presetsEl.dataset.built) { 
    presetsEl.dataset.built='1'; 
    presetsEl.innerHTML=THEME_PRESETS.map((p,i)=>`<button class="theme-preset-chip" onclick="applyPreset(${i})" style="background:${p.vars['--surface']};border-color:${p.vars['--border2']};color:${p.vars['--text2']}">${p.name}</button>`).join(''); 
  } 
  const grid=document.getElementById('themePickersGrid'); 
  if (grid&&!grid.dataset.built) { 
    grid.dataset.built='1'; 
    grid.innerHTML=THEME_VARS.filter(v => v.key !== '--notes-font-size').map(v=>{
      const current=getCssVar(v.key)||'#000000';
      return `<div class="theme-color-row" onclick="document.getElementById('cp_${v.key.replace('--','')}').click()"><div class="theme-color-swatch" style="background:${current}"><input type="color" id="cp_${v.key.replace('--','')}" value="${current.startsWith('#')?current:rgbToHexFromStr(current)}" oninput="onPickerChange('${v.key}',this.value)" onchange="onPickerChange('${v.key}',this.value)"></div><span class="theme-color-label">${v.label}</span></div>`;
    }).join(''); 
  } else { syncPickerSwatches(); }
  // Set up slider
  const slider = document.getElementById('notesFontSizeSlider');
  const valSpan = document.getElementById('notesFontSizeVal');
  if (slider) {
    const currentSize = getCssVar('--notes-font-size') || '16px';
    slider.value = parseInt(currentSize);
    valSpan.textContent = currentSize;
  }
}
function syncPickerSwatches() { 
  THEME_VARS.filter(v => v.key !== '--notes-font-size').forEach(v=>{
    const current=getCssVar(v.key);
    const swatch=document.querySelector(`#cp_${v.key.replace('--','')}`);
    if(swatch&&current){swatch.parentElement.style.background=current;swatch.value=_toHex6(current);}
  }); 
}
function onPickerChange(key, value) { 
  const vars={}; vars[key]=value; 
  applyTheme(vars,false); 
  const swatch=document.getElementById('cp_'+key.replace('--','')); 
  if (swatch) swatch.parentElement.style.background=value; 
  saveCurrentTheme(); 
}
function applyPreset(idx) { 
  const preset=THEME_PRESETS[idx]; if (!preset) return; 
  applyTheme(preset.vars); 
  const grid=document.getElementById('themePickersGrid'); if (grid) delete grid.dataset.built; 
  buildThemePanel(); 
  saveCurrentTheme(); 
  Persist.set('tp_theme_name', preset.name);
  try { localStorage.removeItem('tp_effect_override'); } catch (e) {}
  _currentFxIdx = -1;
  showToast(`🎨 ${preset.name} applied`); 
  if (window.applyThemeEffect) applyThemeEffect(preset.name);
}
function saveCurrentTheme() { 
  const current={}; 
  THEME_VARS.forEach(v=>{ current[v.key]=getCssVar(v.key); }); 
  Persist.set('tp_theme',JSON.stringify(current)); 
}
function rgbToHexFromStr(str) { const m=str.match(/\d+/g); if (!m||m.length<3) return '#000000'; return '#'+m.slice(0,3).map(x=>parseInt(x).toString(16).padStart(2,'0')).join(''); }

let _fxEnabled = localStorage.getItem('tp_fx_enabled') !== '0';
const _EFFECT_NAMES = ['Obsidian', 'Abyss', 'Emerald', 'Crimson', 'Sakura', 'Nebula', 'Desert', 'Terminal', 'Slate', 'Mocha', 'Snow', 'Fireflies', 'Rain', 'Fog'];
let _currentFxIdx = _EFFECT_NAMES.indexOf(localStorage.getItem('tp_effect_override') || '');

function _resolveActiveEffectName() {
  const override = localStorage.getItem('tp_effect_override');
  if (override) return override;
  const name = localStorage.getItem('tp_theme_name');
  if (name) return name;
  const saved = safeJsonParse('tp_theme', {});
  const accent = saved['--accent'] || '';
  const preset = THEME_PRESETS.find(p => p.vars['--accent'] === accent);
  return preset ? preset.name : THEME_PRESETS[0].name;
}

function toggleEffects() {
  _fxEnabled = !_fxEnabled;
  Persist.set('tp_fx_enabled', _fxEnabled ? '1' : '0');
  const btn = document.getElementById('fxToggleBtn');
  if (!_fxEnabled) {
    if (window.stopThemeEffect) window.stopThemeEffect();
    if (btn) btn.textContent = '⛔ Off';
  } else {
    const name = _resolveActiveEffectName();
    if (name && window.applyThemeEffect) window.applyThemeEffect(name);
    if (btn) btn.textContent = '✅ On';
  }
}

function cycleEffect() {
  _currentFxIdx = (_currentFxIdx + 1) % _EFFECT_NAMES.length;
  const name = _EFFECT_NAMES[_currentFxIdx];
  Persist.set('tp_effect_override', name);
  if (_fxEnabled && window.applyThemeEffect) {
    window.applyThemeEffect(name);
    showToast('🎬 Effect: ' + name);
  } else {
    showToast('🎬 Effect selected: ' + name + ' (effects are Off)');
  }
}
