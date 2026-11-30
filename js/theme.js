const THEME_PRESETS = [
  {
    name: 'Obsidian',
    mode: 'dark',
    effect: 'Obsidian',
    vars: {
      '--bg':'#080a0f','--surface':'#0f1219','--surface2':'#161b26','--surface3':'#1f2636',
      '--border':'#232b3c','--border2':'#313c54','--text':'#f1f5f9','--text2':'#94a3b8','--text3':'#5e6b82',
      '--accent':'#3b82f6','--accent2':'#60a5fa','--green':'#10b981','--red':'#f43f5e',
      '--yellow':'#f59e0b','--cyan':'#22d3ee','--purple':'#a78bfa','--notes-font-size':'15px'
    }
  },
  {
    name: 'Abyss',
    mode: 'dark',
    effect: 'Abyss',
    vars: {
      '--bg':'#04101d','--surface':'#081b2e','--surface2':'#0e2740','--surface3':'#153554',
      '--border':'#193c5e','--border2':'#24537f','--text':'#e6f5ff','--text2':'#82b7d9','--text3':'#4d7c9e',
      '--accent':'#00b8e6','--accent2':'#56d8fa','--green':'#14d69c','--red':'#ff5a7a',
      '--yellow':'#fbbf24','--cyan':'#67e8f9','--purple':'#a78bfa','--notes-font-size':'15px'
    }
  },
  {
    name: 'Emerald',
    mode: 'dark',
    effect: 'Emerald',
    vars: {
      '--bg':'#05130d','--surface':'#0a2017','--surface2':'#112d21','--surface3':'#193d2d',
      '--border':'#1e4634','--border2':'#2b6149','--text':'#e7faef','--text2':'#82be9e','--text3':'#4b7f64',
      '--accent':'#10b981','--accent2':'#34d399','--green':'#22c55e','--red':'#f43f5e',
      '--yellow':'#facc15','--cyan':'#2dd4bf','--purple':'#a78bfa','--notes-font-size':'15px'
    }
  },
  {
    name: 'Crimson',
    mode: 'dark',
    effect: 'Crimson',
    vars: {
      '--bg':'#14060a','--surface':'#200a11','--surface2':'#2d101a','--surface3':'#3c1724',
      '--border':'#471d2c','--border2':'#61283c','--text':'#fdeff2','--text2':'#c9899b','--text3':'#874d5f',
      '--accent':'#f43f5e','--accent2':'#fb7185','--green':'#10b981','--red':'#fb3b5b',
      '--yellow':'#f59e0b','--cyan':'#38bdf8','--purple':'#c084fc','--notes-font-size':'15px'
    }
  },
  {
    name: 'Sakura',
    mode: 'dark',
    effect: 'Sakura',
    vars: {
      '--bg':'#160b18','--surface':'#221226','--surface2':'#301a35','--surface3':'#402347',
      '--border':'#4b2b52','--border2':'#663b70','--text':'#fdf0fb','--text2':'#d09cc9','--text3':'#8a5d85',
      '--accent':'#ec4899','--accent2':'#f472b6','--green':'#22c58b','--red':'#fb5678',
      '--yellow':'#fbbf24','--cyan':'#38bdf8','--purple':'#e879f9','--notes-font-size':'15px'
    }
  },
  {
    name: 'Nebula',
    mode: 'dark',
    effect: 'Nebula',
    vars: {
      '--bg':'#0c081c','--surface':'#150f2e','--surface2':'#1f1742','--surface3':'#2a2057',
      '--border':'#332866','--border2':'#47388a','--text':'#f2eeff','--text2':'#a89bd4','--text3':'#6b5f99',
      '--accent':'#8b5cf6','--accent2':'#b494ff','--green':'#10d696','--red':'#f43f5e',
      '--yellow':'#fbbf24','--cyan':'#38bdf8','--purple':'#d946ef','--notes-font-size':'15px'
    }
  },
  {
    name: 'Desert',
    mode: 'dark',
    effect: 'Desert',
    vars: {
      '--bg':'#151008','--surface':'#21190d','--surface2':'#2f2414','--surface3':'#3e301b',
      '--border':'#4a3a22','--border2':'#66502f','--text':'#fbf3e4','--text2':'#c9b089','--text3':'#847052',
      '--accent':'#f59e0b','--accent2':'#fcd34d','--green':'#22c58b','--red':'#ef4444',
      '--yellow':'#fde047','--cyan':'#38bdf8','--purple':'#c084fc','--notes-font-size':'15px'
    }
  },
  {
    name: 'Terminal',
    mode: 'dark',
    effect: 'Terminal',
    vars: {
      '--bg':'#030a04','--surface':'#071409','--surface2':'#0d2010','--surface3':'#142e18',
      '--border':'#1a3b20','--border2':'#26572f','--text':'#dcffe4','--text2':'#72d68a','--text3':'#3b7d4c',
      '--accent':'#00e65b','--accent2':'#4dff91','--green':'#00e65b','--red':'#ff4d5a',
      '--yellow':'#facc15','--cyan':'#2dd4bf','--purple':'#a78bfa','--notes-font-size':'15px'
    }
  },
  {
    name: 'Slate',
    mode: 'dark',
    effect: 'Slate',
    vars: {
      '--bg':'#0f172a','--surface':'#162238','--surface2':'#1e2e4a','--surface3':'#283c5f',
      '--border':'#2c4166','--border2':'#3d5885','--text':'#f8fafc','--text2':'#9db2ce','--text3':'#647a99',
      '--accent':'#38bdf8','--accent2':'#7dd3fc','--green':'#34d399','--red':'#fb7185',
      '--yellow':'#fbbf24','--cyan':'#67e8f9','--purple':'#c084fc','--notes-font-size':'15px'
    }
  },
  {
    name: 'Mocha',
    mode: 'dark',
    effect: 'Mocha',
    vars: {
      '--bg':'#140e0a','--surface':'#201711','--surface2':'#2d2119','--surface3':'#3b2c22',
      '--border':'#47362b','--border2':'#614a3b','--text':'#f7ede2','--text2':'#c4a992','--text3':'#826c5a',
      '--accent':'#e0834a','--accent2':'#f2a777','--green':'#5fc77c','--red':'#e85d63',
      '--yellow':'#e0b24c','--cyan':'#6fc5cf','--purple':'#b794f4','--notes-font-size':'15px'
    }
  },
  {
    name: 'Arctic',
    mode: 'dark',
    effect: 'Snow',
    vars: {
      '--bg':'#0a131c','--surface':'#101e2b','--surface2':'#182b3d','--surface3':'#213a52',
      '--border':'#25425c','--border2':'#355b7d','--text':'#eff8ff','--text2':'#9ec1db','--text3':'#60839e',
      '--accent':'#60c5ff','--accent2':'#9be0ff','--green':'#2dd4bf','--red':'#fb7185',
      '--yellow':'#fde047','--cyan':'#7dd3fc','--purple':'#a5b4fc','--notes-font-size':'15px'
    }
  },
  {
    name: 'Daylight',
    mode: 'light',
    effect: '',
    vars: {
      '--bg':'#f3f6fb','--surface':'#ffffff','--surface2':'#f1f5f9','--surface3':'#e2e8f0',
      '--border':'#dce3ee','--border2':'#c2cddf','--text':'#0f172a','--text2':'#475569','--text3':'#64748b',
      '--accent':'#2563eb','--accent2':'#1d4ed8','--green':'#059669','--red':'#e11d48',
      '--yellow':'#d97706','--cyan':'#0891b2','--purple':'#7c3aed','--notes-font-size':'15px'
    }
  }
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

function _hexToRgb(hex) {
  const h = _toHex6(hex);
  return {
    r: parseInt(h.slice(1, 3), 16) || 0,
    g: parseInt(h.slice(3, 5), 16) || 0,
    b: parseInt(h.slice(5, 7), 16) || 0
  };
}

function _relativeLuminance(hex) {
  const { r, g, b } = _hexToRgb(hex);
  const srgb = [r, g, b].map(v => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * srgb[0] + 0.7152 * srgb[1] + 0.0722 * srgb[2];
}

function getCssVar(key) {
  return getComputedStyle(document.documentElement).getPropertyValue(key).trim();
}

function applyTheme(vars, animate = true) {
  const root = document.documentElement;
  if (animate) {
    document.body.style.transition = 'background 0.25s ease, color 0.2s ease';
    setTimeout(() => { document.body.style.transition = ''; }, 300);
  }
  Object.entries(vars).forEach(([k, v]) => {
    if (!v) return;
    root.style.setProperty(k, v);
    if (k === '--notes-font-size') {
      const slider = document.getElementById('notesFontSizeSlider');
      const valSpan = document.getElementById('notesFontSizeVal');
      if (slider) slider.value = parseInt(v, 10);
      if (valSpan) valSpan.textContent = v;
    }
  });

  // Derive mode (dark vs light) automatically from --bg luminance
  const bgColor = vars['--bg'] || getCssVar('--bg') || '#080a0f';
  const isLight = _relativeLuminance(bgColor) > 0.42;
  root.setAttribute('data-theme-mode', isLight ? 'light' : 'dark');

  // Derive dynamic accent, profit, and loss tints + high-contrast primary button text
  const acc = vars['--accent'] || getCssVar('--accent');
  if (acc) {
    const { r, g, b } = _hexToRgb(acc);
    root.style.setProperty('--accent-glow', `rgba(${r},${g},${b},${isLight ? '0.18' : '0.32'})`);
    root.style.setProperty('--accent-soft', `rgba(${r},${g},${b},${isLight ? '0.10' : '0.15'})`);
    root.style.setProperty('--glow', `0 0 28px rgba(${r},${g},${b},${isLight ? '0.14' : '0.22'})`);
    const accLum = _relativeLuminance(acc);
    root.style.setProperty('--btn-primary-fg', accLum > 0.48 ? '#090d14' : '#ffffff');
  }

  const grn = vars['--green'] || getCssVar('--green');
  if (grn) {
    const { r, g, b } = _hexToRgb(grn);
    root.style.setProperty('--green-bg', `rgba(${r},${g},${b},${isLight ? '0.11' : '0.13'})`);
    root.style.setProperty('--glow-green', `0 0 18px rgba(${r},${g},${b},0.22)`);
  }

  const rd = vars['--red'] || getCssVar('--red');
  if (rd) {
    const { r, g, b } = _hexToRgb(rd);
    root.style.setProperty('--red-bg', `rgba(${r},${g},${b},${isLight ? '0.10' : '0.13'})`);
    root.style.setProperty('--glow-red', `0 0 18px rgba(${r},${g},${b},0.22)`);
  }
}

function updateNotesFontSize(val) {
  const px = val + 'px';
  document.documentElement.style.setProperty('--notes-font-size', px);
  const span = document.getElementById('notesFontSizeVal');
  if (span) span.textContent = px;
  saveCurrentTheme();
}

function _syncActivePresetChips() {
  const savedName = localStorage.getItem('tp_theme_name') || THEME_PRESETS[0].name;
  let activeLabel = 'Custom';
  document.querySelectorAll('#themePresets .theme-preset-chip').forEach((btn, i) => {
    const p = THEME_PRESETS[i];
    const isMatch = Boolean(p && savedName.includes(p.name));
    btn.classList.toggle('active', isMatch);
    btn.setAttribute('aria-pressed', isMatch ? 'true' : 'false');
    if (isMatch) activeLabel = p.name;
  });
  const badge = document.getElementById('themeActiveBadge');
  if (badge) badge.textContent = activeLabel;
}

function _syncEffectControls() {
  const btn = document.getElementById('fxToggleBtn');
  if (btn) {
    btn.textContent = _fxEnabled ? 'Effects On' : 'Effects Off';
    btn.classList.toggle('is-on', _fxEnabled);
    btn.setAttribute('aria-pressed', _fxEnabled ? 'true' : 'false');
  }
  const sel = document.getElementById('fxEffectSelect');
  if (sel) {
    const override = localStorage.getItem('tp_effect_override') || '';
    sel.value = override;
  }
  const slider = document.getElementById('fxIntensitySlider');
  const valSpan = document.getElementById('fxIntensityVal');
  const pct = _getFxIntensityPct();
  if (slider) slider.value = pct;
  if (valSpan) valSpan.textContent = pct + '%';
}

function _getFxIntensityPct() {
  const raw = parseInt(localStorage.getItem('tp_fx_intensity') || '85', 10);
  if (isNaN(raw)) return 85;
  return Math.max(20, Math.min(100, raw));
}

function updateFxIntensity(val) {
  const pct = Math.max(20, Math.min(100, parseInt(val, 10) || 85));
  Persist.set('tp_fx_intensity', String(pct));
  const valSpan = document.getElementById('fxIntensityVal');
  if (valSpan) valSpan.textContent = pct + '%';
  if (typeof window.setThemeEffectIntensity === 'function') {
    window.setThemeEffectIntensity(pct / 100);
  }
}

function resetTheme() {
  applyTheme(THEME_PRESETS[0].vars);
  Persist.set('tp_theme', JSON.stringify(THEME_PRESETS[0].vars));
  Persist.set('tp_theme_name', THEME_PRESETS[0].name);
  Persist.set('tp_fx_intensity', '85');
  try { localStorage.removeItem('tp_effect_override'); } catch (e) {}
  _currentFxIdx = -1;
  syncPickerSwatches();
  _syncActivePresetChips();
  _syncEffectControls();
  if (_fxEnabled && window.applyThemeEffect) window.applyThemeEffect(THEME_PRESETS[0].effect);
}

function loadSavedTheme() {
  const saved = localStorage.getItem('tp_theme');
  if (saved) {
    try {
      const theme = JSON.parse(saved);
      applyTheme(theme, false);
      if (theme['--notes-font-size']) {
        const slider = document.getElementById('notesFontSizeSlider');
        const valSpan = document.getElementById('notesFontSizeVal');
        if (slider) slider.value = parseInt(theme['--notes-font-size'], 10);
        if (valSpan) valSpan.textContent = theme['--notes-font-size'];
      }
    } catch (e) {}
  } else {
    applyTheme(THEME_PRESETS[0].vars, false);
  }

  _fxEnabled = localStorage.getItem('tp_fx_enabled') !== '0';
  const effectKey = _resolveActiveEffectName();
  if (_fxEnabled && effectKey && window.applyThemeEffect) {
    window.applyThemeEffect(effectKey);
  } else if (!_fxEnabled && window.stopThemeEffect) {
    window.stopThemeEffect();
  }
  _syncEffectControls();
}

function toggleThemePanel() {
  const panel = document.getElementById('themePanel');
  if (!panel) return;
  panel.classList.toggle('open');
  document.getElementById('bgPanel')?.classList.remove('open');
  if (panel.classList.contains('open')) buildThemePanel();
}

document.addEventListener('click', e => {
  const wrap = document.querySelector('.theme-panel-wrap');
  const panel = document.getElementById('themePanel');
  if (panel && wrap && !wrap.contains(e.target)) panel.classList.remove('open');
  const bgWrap = document.querySelector('.bg-panel-wrap');
  const bgP = document.getElementById('bgPanel');
  if (bgP && bgWrap && !bgWrap.contains(e.target)) bgP.classList.remove('open');
});

function buildThemePanel() {
  const presetsEl = document.getElementById('themePresets');
  if (presetsEl && !presetsEl.dataset.built) {
    presetsEl.dataset.built = '1';
    presetsEl.innerHTML = THEME_PRESETS.map((p, i) => `
      <button type="button" class="theme-preset-chip" onclick="applyPreset(${i})" aria-pressed="false">
        <span class="theme-swatch-bar" aria-hidden="true">
          <i style="background:${p.vars['--bg']}"></i>
          <i style="background:${p.vars['--surface2']}"></i>
          <i style="background:${p.vars['--accent']}"></i>
        </span>
        <span class="theme-preset-name">${p.name}</span>
      </button>
    `).join('');
  }
  _syncActivePresetChips();
  _syncEffectControls();

  const grid = document.getElementById('themePickersGrid');
  if (grid && !grid.dataset.built) {
    grid.dataset.built = '1';
    grid.innerHTML = THEME_VARS.filter(v => v.key !== '--notes-font-size').map(v => {
      const slug = v.key.replace('--', '');
      const current = _toHex6(getCssVar(v.key) || '#000000');
      return `
        <label class="theme-color-row" for="cp_${slug}">
          <span class="theme-color-swatch" id="sw_${slug}" style="background:${current}">
            <input type="color" id="cp_${slug}" value="${current}" oninput="onPickerChange('${v.key}',this.value)" onchange="onPickerChange('${v.key}',this.value)">
          </span>
          <span class="theme-color-meta">
            <span class="theme-color-label">${v.label}</span>
            <span class="theme-color-hex" id="hex_${slug}">${current}</span>
          </span>
        </label>
      `;
    }).join('');
  } else {
    syncPickerSwatches();
  }

  const slider = document.getElementById('notesFontSizeSlider');
  const valSpan = document.getElementById('notesFontSizeVal');
  if (slider) {
    const currentSize = getCssVar('--notes-font-size') || '15px';
    slider.value = parseInt(currentSize, 10);
    if (valSpan) valSpan.textContent = currentSize;
  }
}

function syncPickerSwatches() {
  THEME_VARS.filter(v => v.key !== '--notes-font-size').forEach(v => {
    const slug = v.key.replace('--', '');
    const current = _toHex6(getCssVar(v.key));
    const input = document.getElementById('cp_' + slug);
    const sw = document.getElementById('sw_' + slug);
    const hexEl = document.getElementById('hex_' + slug);
    if (input) input.value = current;
    if (sw) sw.style.background = current;
    if (hexEl) hexEl.textContent = current;
  });
}

function onPickerChange(key, value) {
  const hex = _toHex6(value);
  const vars = {};
  vars[key] = hex;
  applyTheme(vars, false);
  const slug = key.replace('--', '');
  const sw = document.getElementById('sw_' + slug);
  const hexEl = document.getElementById('hex_' + slug);
  if (sw) sw.style.background = hex;
  if (hexEl) hexEl.textContent = hex;
  Persist.set('tp_theme_name', 'Custom');
  _syncActivePresetChips();
  saveCurrentTheme();
}

function applyPreset(idx) {
  const preset = THEME_PRESETS[idx];
  if (!preset) return;
  applyTheme(preset.vars);
  Persist.set('tp_theme_name', preset.name);
  try { localStorage.removeItem('tp_effect_override'); } catch (e) {}
  _currentFxIdx = -1;
  syncPickerSwatches();
  _syncActivePresetChips();
  _syncEffectControls();
  saveCurrentTheme();
  showToast(`${preset.name} theme applied`);
  if (_fxEnabled) {
    if (preset.effect && window.applyThemeEffect) {
      window.applyThemeEffect(preset.effect);
    } else if (window.stopThemeEffect) {
      window.stopThemeEffect();
    }
  }
}

function saveCurrentTheme() {
  const current = {};
  THEME_VARS.forEach(v => { current[v.key] = getCssVar(v.key); });
  Persist.set('tp_theme', JSON.stringify(current));
}

function rgbToHexFromStr(str) {
  const m = str.match(/\d+/g);
  if (!m || m.length < 3) return '#000000';
  return '#' + m.slice(0, 3).map(x => parseInt(x, 10).toString(16).padStart(2, '0')).join('');
}

let _fxEnabled = localStorage.getItem('tp_fx_enabled') !== '0';
const _EFFECT_NAMES = ['Obsidian', 'Abyss', 'Emerald', 'Crimson', 'Sakura', 'Nebula', 'Desert', 'Terminal', 'Slate', 'Mocha', 'Snow', 'Fireflies', 'Rain', 'Fog'];
let _currentFxIdx = _EFFECT_NAMES.indexOf(localStorage.getItem('tp_effect_override') || '');

function _resolveActiveEffectName() {
  const override = localStorage.getItem('tp_effect_override');
  if (override) return override;
  const name = localStorage.getItem('tp_theme_name');
  if (name) {
    const matchedPreset = THEME_PRESETS.find(p => name.includes(p.name));
    if (matchedPreset) return matchedPreset.effect;
    return name;
  }
  const saved = safeJsonParse('tp_theme', {});
  const accent = saved['--accent'] || '';
  const preset = THEME_PRESETS.find(p => p.vars['--accent'] === accent);
  return preset ? preset.effect : THEME_PRESETS[0].effect;
}

function selectEffect(effectName) {
  if (!effectName) {
    try { localStorage.removeItem('tp_effect_override'); } catch (e) {}
    _currentFxIdx = -1;
    const autoName = _resolveActiveEffectName();
    if (_fxEnabled) {
      if (autoName && window.applyThemeEffect) window.applyThemeEffect(autoName);
      else if (window.stopThemeEffect) window.stopThemeEffect();
    }
    showToast('Effect synced to theme');
    return;
  }
  Persist.set('tp_effect_override', effectName);
  _currentFxIdx = _EFFECT_NAMES.indexOf(effectName);
  if (!_fxEnabled) {
    _fxEnabled = true;
    Persist.set('tp_fx_enabled', '1');
  }
  if (window.applyThemeEffect) window.applyThemeEffect(effectName);
  _syncEffectControls();
  showToast('Effect: ' + effectName);
}

function toggleEffects() {
  _fxEnabled = !_fxEnabled;
  Persist.set('tp_fx_enabled', _fxEnabled ? '1' : '0');
  if (!_fxEnabled) {
    if (window.stopThemeEffect) window.stopThemeEffect();
  } else {
    const name = _resolveActiveEffectName();
    if (name && window.applyThemeEffect) window.applyThemeEffect(name);
    else if (window.applyThemeEffect) window.applyThemeEffect('Obsidian');
  }
  _syncEffectControls();
}

function cycleEffect() {
  _currentFxIdx = (_currentFxIdx + 1) % _EFFECT_NAMES.length;
  const name = _EFFECT_NAMES[_currentFxIdx];
  Persist.set('tp_effect_override', name);
  if (!_fxEnabled) {
    _fxEnabled = true;
    Persist.set('tp_fx_enabled', '1');
  }
  if (window.applyThemeEffect) window.applyThemeEffect(name);
  _syncEffectControls();
  showToast('Effect: ' + name);
}
