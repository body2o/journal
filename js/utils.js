// ============================================================
// UTILS — shared helpers (must load first)
// ============================================================

// Escape text for safe use inside HTML (element content AND quoted attributes).
function esc(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Turn any value into a JS string literal that is safe inside an inline
// onclick="..." attribute:   onclick="doThing(${jsAttr(id)})"
function jsAttr(v) {
  return esc(JSON.stringify(String(v == null ? '' : v)));
}

// Only allow simple hex colours coming from stored/cloud data.
function safeColor(c, fallback) {
  return (typeof c === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(c)) ? c : (fallback || '#4f8cff');
}

// Collision-free ids (Date.now() can repeat within the same millisecond).
function newId(prefix) {
  let u;
  if (typeof crypto !== 'undefined' && crypto.randomUUID) u = crypto.randomUUID();
  else u = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10);
  return prefix ? prefix + '_' + u : u;
}

// Safe number for display (cloud rows can contain null / strings).
function num(v, fallback) {
  const n = typeof v === 'number' ? v : parseFloat(v);
  return isNaN(n) ? (fallback === undefined ? 0 : fallback) : n;
}

// Parse JSON from Persist (IndexedDB cache) or localStorage without ever throwing.
// A corrupt value is reported in window.__corruptKeys so recovery can restore it.
function safeJsonParse(key, fallback) {
  let raw = null;
  try {
    raw = (typeof Persist !== 'undefined' && typeof Persist.get === 'function')
      ? Persist.get(key)
      : localStorage.getItem(key);
  } catch (e) { return fallback; }
  if (raw == null || raw === '') return fallback;
  try {
    const v = JSON.parse(raw);
    return (v === null || v === undefined) ? fallback : v;
  } catch (e) {
    console.error('Corrupt stored value for', key, e);
    (window.__corruptKeys = window.__corruptKeys || []).push(key);
    return fallback;
  }
}

// Local calendar date / time strings. toISOString() is UTC, which puts a trade on the
// wrong day for anyone not on UTC (e.g. Egypt, UTC+2, after midnight).
function pad2(n) { return String(n).padStart(2, '0'); }
function localDateStr(d) {
  d = d || new Date();
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
}
function localDateTimeStr(d) {
  d = d || new Date();
  return localDateStr(d) + 'T' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
}

// Parse stored trade/log date strings in local time (date-only YYYY-MM-DD strings
// are treated as local noon so negative UTC offsets never shift them a day back).
function parseLocalDate(str) {
  if (!str) return null;
  const s = String(str).trim();
  const d = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(s + 'T12:00:00') : new Date(s);
  return isNaN(d.getTime()) ? null : d;
}

function formatBytes(n) {
  n = Number(n) || 0;
  if (n < 1024) return n + ' B';
  if (n < 1048576) return (n / 1024).toFixed(1) + ' KB';
  if (n < 1073741824) return (n / 1048576).toFixed(1) + ' MB';
  if (n < 1099511627776) return (n / 1073741824).toFixed(2) + ' GB';
  return (n / 1099511627776).toFixed(2) + ' TB';
}

if (typeof module !== 'undefined' && module.exports) module.exports = { esc, jsAttr, safeColor, newId, num, localDateStr, localDateTimeStr, parseLocalDate, formatBytes };
