// ── Bilingual direction fix ──────────────────────────────────────
(function applyBidiAuto() {
  function setDir(root) {
    root.querySelectorAll('textarea, .lightbox-comment-text').forEach(el => { el.dir = 'auto'; });
    root.querySelectorAll('input[type="text"], input:not([type])').forEach(el => {
      if (!el.classList.contains('jnl-symbol-input')) el.dir = 'auto';
    });
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setDir(document));
  } else {
    setDir(document);
  }
  const obs = new MutationObserver(mutations => {
    mutations.forEach(m => m.addedNodes.forEach(node => {
      if (node.nodeType === 1) setDir(node);
    }));
  });
  obs.observe(document.body, { childList: true, subtree: true });
})();
