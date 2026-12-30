/* Fitur umum: peringatan offline dan garis loading */
;(() => {
  if (window.self !== window.top || window.__SI_FITUR__) return;
  window.__SI_FITUR__ = true;

  const pasang = () => {
    if (!document.documentElement) return setTimeout(pasang, 20);

    // Shadow DOM dan dipasang di luar body supaya tidak bentrok dengan CSS situs
    const host = document.createElement('si-fitur');
    const root = host.attachShadow({ mode: 'closed' });
    root.innerHTML = `
      <style>
        #bar { position: fixed; top: 0; left: 0; height: 3px; width: 0; background: #e50914;
               z-index: 2147483647; pointer-events: none; }
        #bar.jalan { width: 90%; transition: width 8s cubic-bezier(.1,.7,.3,1); }
        #off { position: fixed; bottom: 16px; left: 50%; transform: translateX(-50%);
               z-index: 2147483647; background: #181818; color: #fff; border: 1px solid #555;
               border-radius: 6px; padding: 12px 16px; font: 14px Arial, sans-serif;
               white-space: nowrap; }
        #off[hidden] { display: none; }
        button { margin-left: 12px; background: #e50914; color: #fff; border: 0;
                 border-radius: 4px; padding: 6px 12px; cursor: pointer; }
      </style>
      <div id="bar"></div>
      <div id="off" hidden>Internet terputus<button>Coba lagi</button></div>`;
    document.documentElement.appendChild(host);

    const bar = root.getElementById('bar');
    const off = root.getElementById('off');
    const cek = () => { off.hidden = navigator.onLine; };
    root.querySelector('button').onclick = () => { if (navigator.onLine) location.reload(); };
    addEventListener('online', cek);
    addEventListener('offline', cek);
    cek();

    // Bantuan (F1), favorit (Alt+D simpan, Alt+B daftar), salin link (Alt+C), ke atas
    const tambah = (tag, teks, css) => {
      const e = document.createElement(tag);
      e.textContent = teks;
      e.style.cssText = css || '';
      return e;
    };
    const gaya = 'position:fixed;z-index:2147483647;background:#181818;color:#fff;border:1px solid #555;border-radius:6px;font:14px Arial,sans-serif;';
    const panel = tambah('div', '', gaya + 'top:80px;right:16px;padding:16px;width:300px;max-height:60vh;overflow:auto;display:none');
    const naik = tambah('button', '↑', gaya + 'right:16px;bottom:16px;width:42px;height:42px;display:none;cursor:pointer;margin:0');
    const info = tambah('div', '', gaya + 'left:50%;top:16px;transform:translateX(-50%);padding:10px 16px;display:none');
    root.append(panel, naik, info);

    let waktu;
    const pesan = t => {
      info.textContent = t;
      info.style.display = 'block';
      clearTimeout(waktu);
      waktu = setTimeout(() => { info.style.display = 'none'; }, 2000);
    };
    const baca = () => {
      try { return JSON.parse(localStorage.getItem('si-favorit')) || []; } catch { return []; }
    };
    const simpan = d => {
      try { localStorage.setItem('si-favorit', JSON.stringify(d)); return true; } catch { return false; }
    };
    const buka = (judul, isi) => {
      panel.replaceChildren(tambah('b', judul), ...isi);
      panel.style.display = 'block';
    };
    const favorit = () => {
      const d = baca();
      buka('Favorit', d.length ? d.map((x, i) => {
        const baris = tambah('div', '', 'margin-top:10px');
        const a = tambah('a', x.judul, 'color:#fff');
        a.href = x.url;
        const hapus = tambah('button', '×', 'padding:0 8px');
        hapus.onclick = () => { d.splice(i, 1); simpan(d); favorit(); };
        baris.append(a, hapus);
        return baris;
      }) : [tambah('p', 'Belum ada. Tekan Alt+D untuk menyimpan halaman.')]);
    };

    addEventListener('keydown', e => {
      const k = e.key.toLowerCase();
      if (e.key === 'F1') {
        e.preventDefault();
        buka('StreamingIndo', ['Esc: kembali', 'Alt+Home: Website Utama', 'Alt+1 sampai 8: pindah situs',
          'Ctrl+K: cari', 'Alt+D: simpan favorit', 'Alt+B: daftar favorit', 'Alt+C: salin link'].map(t => tambah('p', t)));
      } else if (e.altKey && k === 'd') {
        e.preventDefault();
        const d = baca().filter(x => x.url !== location.href);
        d.unshift({ judul: document.title, url: location.href });
        pesan(simpan(d) ? 'Disimpan ke favorit' : 'Gagal menyimpan');
      } else if (e.altKey && k === 'b') {
        e.preventDefault();
        favorit();
      } else if (e.altKey && k === 'c') {
        e.preventDefault();
        navigator.clipboard.writeText(location.href).then(() => pesan('Link disalin'), () => pesan('Gagal menyalin'));
      } else if (e.key === 'Escape' && panel.style.display === 'block') {
        panel.style.display = 'none';
        e.stopImmediatePropagation();
      }
    }, true);

    naik.onclick = () => scrollTo({ top: 0, behavior: 'smooth' });
    addEventListener('scroll', () => { naik.style.display = scrollY > 600 ? 'block' : 'none'; }, { passive: true });

    addEventListener('beforeunload', () => bar.classList.add('jalan'));
    // Hapus garis kalau kembali lewat riwayat, atau pindah halaman batal
    addEventListener('pageshow', () => bar.classList.remove('jalan'));
    addEventListener('focus', () => bar.classList.remove('jalan'));
  };
  pasang();
})();
