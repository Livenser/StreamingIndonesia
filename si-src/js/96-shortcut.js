/* Shortcut keyboard StreamingIndo */
;(() => {
  if (window.self !== window.top || window.__SI_SHORTCUT__) return;
  window.__SI_SHORTCUT__ = true;

  const pakai = e => { e.preventDefault(); e.stopImmediatePropagation(); };

  // Cek dialog sebelum script lain atau browser menutupnya
  addEventListener('keydown', e => {
    if (e.repeat) return;
    const diKolom = e.target.closest?.('input, textarea, select, [contenteditable="true"]');

    if (e.key === 'Escape') {
      if (diKolom) return e.target.blur();
      // Esc dipakai dulu untuk menutup layar penuh, popup, atau menu
      if (document.fullscreenElement || document.querySelector('dialog[open], .si-drop.open')) return;
      if (document.documentElement.classList.contains('si-cinema')) return;
      // Esc jangan memundurkan halaman saat popup update terbuka
      const gate = document.getElementById('si-update-gate-host');
      if (gate && (!gate.classList.contains('is-toast') || e.target === gate)) return;
      history.back();
    } else if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      pakai(e);
      history.go(e.key === 'ArrowLeft' ? -1 : 1);
    } else if (e.key === 'F5' || (e.ctrlKey && e.key.toLowerCase() === 'r')) {
      pakai(e);
      location.reload();
    } else if (e.key === 'F11') {
      pakai(e);
      if (document.fullscreenElement) document.exitFullscreen();
      else document.documentElement.requestFullscreen();
    } else if (e.ctrlKey && ['+', '=', '-', '0'].includes(e.key)) {
      pakai(e);
      const kini = Number(document.documentElement.style.zoom) || 1;
      const zoom = e.key === '0' ? 1 : Math.min(2, Math.max(0.5, kini + (e.key === '-' ? -0.1 : 0.1)));
      document.documentElement.style.zoom = zoom;
    } else if (e.altKey && e.key === 'Home') {
      e.preventDefault();
      if (window.SI?.WEB_UTAMA) location.assign(SI.WEB_UTAMA.link);
    } else if (e.altKey && /^[1-8]$/.test(e.key)) {
      const web = window.SI?.WEB_LAIN?.[e.key - 1];
      if (web) { e.preventDefault(); location.assign(web.link); }
    } else if (e.ctrlKey && e.key.toLowerCase() === 'k') {
      const cari = document.querySelector('#si-nav input, input[name="s"], input[type="search"]');
      if (cari) { e.preventDefault(); cari.focus(); }
    }
  }, true);
})();
