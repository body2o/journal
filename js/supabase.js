// ============================================================
// SUPABASE CONFIG (USER-PROVIDED CREDENTIALS — saved in localStorage)
// ============================================================
const SB_URL_KEY = 'tp_sb_url';
const SB_ANON_KEY_KEY = 'tp_sb_anon_key';

let SUPABASE_URL = localStorage.getItem(SB_URL_KEY) || '';
let SUPABASE_ANON_KEY = localStorage.getItem(SB_ANON_KEY_KEY) || '';

let supabaseClient = null;

function initSupabase() {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    supabaseClient = null;
    setSyncStatus('', 'Not configured');
    return false;
  }
  try {
    supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    setSyncStatus('connected', 'Connected to Supabase');
    return true;
  } catch(e) {
    supabaseClient = null;
    setSyncStatus('error', 'Connection error');
    return false;
  }
}

let _syncStatusTimer = null;
function setSyncStatus(state, text, resetAfterMs) {
  clearTimeout(_syncStatusTimer);
  _syncStatusTimer = null;
  const dot = document.getElementById('syncDot');
  const txt = document.getElementById('syncText');
  if (dot) { dot.className = 'sync-dot'; if (state === 'connected') dot.classList.add('connected'); else if (state === 'syncing') dot.classList.add('syncing'); else if (state === 'error') dot.classList.add('error'); }
  if (txt) txt.textContent = text;
  if (resetAfterMs) {
    _syncStatusTimer = setTimeout(() => {
      if (txt && txt.textContent === text) setSyncStatus('connected', 'Connected');
    }, resetAfterMs);
  }
}

function saveSupabaseConfig() {
  const urlInput = document.getElementById('sb-url');
  const keyInput = document.getElementById('sb-key');
  const url = (urlInput ? urlInput.value : '').trim();
  const key = (keyInput ? keyInput.value : '').trim();

  if (!url || !key) {
    showToast('⚠️ Enter both URL and Anon Key');
    if (document.getElementById('sb-status'))
      document.getElementById('sb-status').textContent = '⚠️ Please fill in both the Supabase URL and Anon Key.';
    return;
  }

  localStorage.setItem(SB_URL_KEY, url);
  localStorage.setItem(SB_ANON_KEY_KEY, key);
  SUPABASE_URL = url;
  SUPABASE_ANON_KEY = key;
  if (typeof resetCloudImageCache === 'function') resetCloudImageCache();

  const ok = initSupabase();
  if (ok) {
    showToast('✅ Supabase connected & saved');
    if (typeof flushPendingDeletes === 'function') flushPendingDeletes();
    if (document.getElementById('sb-status'))
      document.getElementById('sb-status').textContent = '✅ Saved. Your keys are stored on this device only and will be remembered next time.';
  } else {
    showToast('❌ Could not connect');
    if (document.getElementById('sb-status'))
      document.getElementById('sb-status').textContent = '❌ Could not connect with these credentials.';
  }
}

function clearSupabaseConfig() {
  localStorage.removeItem(SB_URL_KEY);
  localStorage.removeItem(SB_ANON_KEY_KEY);
  SUPABASE_URL = '';
  SUPABASE_ANON_KEY = '';
  supabaseClient = null;
  if (typeof resetCloudImageCache === 'function') resetCloudImageCache();
  setSyncStatus('', 'Not configured');
  const urlInput = document.getElementById('sb-url');
  const keyInput = document.getElementById('sb-key');
  if (urlInput) urlInput.value = '';
  if (keyInput) keyInput.value = '';
  showToast('🗑️ Supabase credentials removed');
  if (document.getElementById('sb-status'))
    document.getElementById('sb-status').textContent = 'Credentials removed from this device.';
}

async function testSupabaseConnection() {
  if (!supabaseClient) { showToast('⚠️ Configure Supabase first'); return; }
  setSyncStatus('syncing', 'Testing...');
  try {
    const { error } = await supabaseClient.from('accounts').select('id').limit(1);
    if (error) throw error;
    setSyncStatus('connected', 'Connected');
    document.getElementById('sb-status').textContent = '✅ Connection successful! Tables are accessible.';
    showToast('✅ Connection works!');
  } catch(e) {
    setSyncStatus('error', 'Error');
    document.getElementById('sb-status').textContent = `❌ Error: ${e.message}`;
    showToast('❌ Connection failed');
  }
}
