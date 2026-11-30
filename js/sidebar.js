// ─────────────────────────────────────────────────────────────────────────────

function _isMobileViewport() { return window.innerWidth <= 900; }

function _syncSidebarBtn() {
  const btn = document.getElementById('sidebarToggle');
  if (!btn) return;
  const isOpen = _isMobileViewport()
    ? document.body.classList.contains('sidebar-mobile-open')
    : !document.body.classList.contains('sidebar-collapsed');
  if (typeof icon === 'function') {
    btn.innerHTML = isOpen ? icon('panelLeft', 15) : icon('menu', 15);
  } else {
    btn.textContent = isOpen ? '✕' : '☰';
  }
  btn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
}

function toggleSidebar() {
  if (_isMobileViewport()) {
    document.body.classList.toggle('sidebar-mobile-open');
    _syncSidebarBtn();
    return;
  }
  const collapsed = document.body.classList.toggle('sidebar-collapsed');
  _syncSidebarBtn();
  if (typeof Persist !== 'undefined') Persist.set('tp_sidebar_collapsed', collapsed ? '1' : '');
  else localStorage.setItem('tp_sidebar_collapsed', collapsed ? '1' : '');
}

function initSidebar() {
  if (localStorage.getItem('tp_sidebar_collapsed')) {
    document.body.classList.add('sidebar-collapsed');
  }
  _syncSidebarBtn();
  const sidebar = document.getElementById('sidebar');
  const toggleBtn = document.getElementById('sidebarToggle');
  let hoverTimer = null;

  function openOnHover() {
    if (_isMobileViewport()) return;
    // Open the menu on hover, whether it is hidden or not
    clearTimeout(hoverTimer);
    if (document.body.classList.contains('sidebar-collapsed')) {
      sidebar.classList.add('sidebar-hover');
      if (toggleBtn) toggleBtn.classList.add('sidebar-hover-active');
    }
  }

  function scheduleClose() {
    clearTimeout(hoverTimer);
    hoverTimer = setTimeout(() => {
      // Close only if the mouse is not over the menu or the button
      if (!sidebar.matches(':hover') && !(toggleBtn && toggleBtn.matches(':hover'))) {
        sidebar.classList.remove('sidebar-hover');
        if (toggleBtn) toggleBtn.classList.remove('sidebar-hover-active');
      }
    }, 200);
  }

  // Hover on the menu itself
  sidebar.addEventListener('mouseenter', openOnHover);
  sidebar.addEventListener('mouseleave', scheduleClose);

  // Close mobile drawer when a navigation item is selected
  sidebar.querySelectorAll('.nav-item').forEach(item => {
    item.addEventListener('click', () => {
      if (_isMobileViewport() && document.body.classList.contains('sidebar-mobile-open')) {
        document.body.classList.remove('sidebar-mobile-open');
        _syncSidebarBtn();
      }
    });
  });

  // Hovering the menu button opens it
  if (toggleBtn) {
    toggleBtn.addEventListener('mouseenter', () => {
      if (_isMobileViewport()) return;
      clearTimeout(hoverTimer);
      if (document.body.classList.contains('sidebar-collapsed')) {
        sidebar.classList.add('sidebar-hover');
        toggleBtn.classList.add('sidebar-hover-active');
      }
    });
    toggleBtn.addEventListener('mouseleave', scheduleClose);
  }

  window.addEventListener('resize', () => {
    if (!_isMobileViewport()) document.body.classList.remove('sidebar-mobile-open');
    _syncSidebarBtn();
  });
}
