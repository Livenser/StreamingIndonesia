(() => {
  if (window.top !== window) return; // jangan jalan di dalam iframe
  if (/(^|\.)github\.com$/i.test(location.hostname)) return; // jangan tutupi halaman rilis GitHub

  const VERSI_APP = "1.0.3";
  const CEK_URL = "https://raw.githubusercontent.com/Livenser/StreamingIndonesia/main/version.json";
  const API_URL =
    "https://api.github.com/repos/Livenser/StreamingIndonesia/contents/version.json?ref=main";
  const HOST_ID = "si-update-gate-host";
  const KEY_LAST_SEEN = "si_last_seen_version";
  const KEY_SNOOZE = "si_update_snooze_v1";
  const KEY_LAST_STATUS = "si_update_last_status_v1";
  const SNOOZE_MS = 24 * 60 * 60 * 1000; // 24 jam
  const FETCH_TIMEOUT_MS = 8000;

  // Ubah daftar ini setiap kali merilis versi baru (tampil di modal sambutan setelah update)
  const CATATAN_RILIS = [
    "Penambahan Streaming baru Anibi Anime",
    "Pengoptimalan Velofix dan Penghilangan Bug Menonton",
    "Tombol Esc tidak lagi memundurkan halaman saat popup update terbuka.",
    "Daftar bantuan (F1) dirapikan.",
    "Ikon aplikasi kini tersedia dalam beberapa ukuran."
  ];

  let guardTimer = null;
  let guardObserver = null;
  let bodyObserved = false;
  let lastReappendAt = 0;
  let aktifHost = null;
  let aktifMode = null;
  let resetTimer = null;
  let keyHandler = null;
  let prevOverflow = null;
  let prevBodyInert = null;
  let prevFocus = null;

  const updateState = (window.__SI_UPDATE_STATE__ = {
    versiApp: VERSI_APP,
    phase: "init",
    endpoint: null,
    source: null,
    status: null,
    errors: [],
    cspViolations: [],
    shouldBlock: false,
    renderError: null,
  });

  document.addEventListener("securitypolicyviolation", (e) => {
    const blocked = String(e.blockedURI || "");
    if (/githubusercontent\.com|api\.github\.com|github\.io/i.test(blocked)) {
      const info = {
        directive: e.effectiveDirective,
        blockedURI: blocked,
        time: new Date().toISOString(),
      };
      updateState.cspViolations.push(info);
      console.warn("[SI UpdateGate] Diblokir CSP situs target:", info);
    }
  });

  function saatRootSiap(cb) {
    if (document.documentElement) {
      cb();
      return;
    }
    let selesai = false;
    const obs = new MutationObserver(() => {
      if (!selesai && document.documentElement) {
        selesai = true;
        obs.disconnect();
        cb();
      }
    });
    obs.observe(document, { childList: true });
    document.addEventListener(
      "DOMContentLoaded",
      () => {
        if (!selesai && document.documentElement) {
          selesai = true;
          obs.disconnect();
          cb();
        }
      },
      { once: true }
    );
  }

  function applyHostResetStyles(host, isToast) {
    const props = [
      ["position", "fixed"],
      ["inset", "0"],
      ["top", "0"],
      ["right", "0"],
      ["bottom", "0"],
      ["left", "0"],
      ["z-index", "2147483647"],
      ["display", "block"],
      ["width", "100%"],
      ["height", "100%"],
      ["margin", "0"],
      ["padding", "0"],
      ["border", "0"],
      ["background", "transparent"],
      ["visibility", "visible"],
      ["opacity", "1"],
      ["transform", "none"],
      ["clip", "auto"],
      ["clip-path", "none"],
      ["pointer-events", isToast ? "none" : "auto"],
    ];
    for (const [k, v] of props) {
      if (
        host.style.getPropertyValue(k) !== v ||
        host.style.getPropertyPriority(k) !== "important"
      ) {
        host.style.setProperty(k, v, "important");
      }
    }
  }

  function sinkronKunci() {
    if (!aktifHost || !document.documentElement) return;
    applyHostResetStyles(aktifHost, aktifMode === "toast");

    if (aktifMode === "wajib" || aktifMode === "sambutan") {
      if (
        document.documentElement.style.getPropertyValue("overflow") !== "hidden" ||
        document.documentElement.style.getPropertyPriority("overflow") !== "important"
      ) {
        document.documentElement.style.setProperty("overflow", "hidden", "important");
      }
      if (document.body) {
        if (prevBodyInert === null) prevBodyInert = Boolean(document.body.inert);
        if (!document.body.inert) document.body.inert = true;
      }
    }

    if (!aktifHost.isConnected) {
      lastReappendAt = Date.now();
      document.documentElement.appendChild(aktifHost);
    } else if (
      aktifMode === "wajib" &&
      aktifHost.nextElementSibling !== null &&
      Date.now() - lastReappendAt > 500
    ) {
      const prevShadowActive = aktifHost.shadowRoot && aktifHost.shadowRoot.activeElement;
      lastReappendAt = Date.now();
      document.documentElement.appendChild(aktifHost);
      if (prevShadowActive && typeof prevShadowActive.focus === "function") {
        try {
          prevShadowActive.focus();
        } catch {}
      }
    }

    if (document.body && guardObserver && !bodyObserved) {
      bodyObserved = true;
      guardObserver.observe(document.body, {
        attributes: true,
        attributeFilter: ["inert", "style"],
      });
    }
  }

  function pasangPenjagaKunci() {
    if (guardObserver) {
      guardObserver.disconnect();
      guardObserver = null;
    }
    bodyObserved = false;
    if (!document.documentElement) return;

    guardObserver = new MutationObserver(() => {
      sinkronKunci();
    });
    guardObserver.observe(document.documentElement, {
      childList: true,
      subtree: false,
      attributes: true,
      attributeFilter: ["style", "class", "hidden"],
    });
    if (aktifHost) {
      guardObserver.observe(aktifHost, {
        attributes: true,
        attributeFilter: ["style", "class", "hidden"],
      });
    }
    if (document.body) {
      bodyObserved = true;
      guardObserver.observe(document.body, {
        attributes: true,
        attributeFilter: ["inert", "style"],
      });
    }

    if (!guardTimer) {
      guardTimer = setInterval(() => {
        if (!aktifHost) return;
        sinkronKunci();
      }, 500);
    }
  }

  function bandingkanVersi(a, b) {
    const pa = String(a).trim().replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
    const pb = String(b).trim().replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
    const len = Math.max(pa.length, pb.length);
    for (let i = 0; i < len; i++) {
      const diff = (pa[i] || 0) - (pb[i] || 0);
      if (diff !== 0) return diff;
    }
    return 0;
  }

  function formatVersi(v) {
    const bersih = String(v || "").trim().replace(/^v/i, "");
    return bersih ? `v${bersih}` : "v-";
  }

  function urlAman(raw) {
    if (typeof raw !== "string") return "";
    try {
      const u = new URL(raw.trim());
      return u.protocol === "https:" || u.protocol === "http:" ? u.href : "";
    } catch {
      return "";
    }
  }

  function bersihkanCatatan(raw) {
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((item) => typeof item === "string")
      .map((item) => item.trim())
      .filter(Boolean);
  }

  function bacaStorage(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  function tulisStorage(key, val) {
    try {
      localStorage.setItem(key, val);
    } catch {}
  }

  function sedangDisnooze(latest) {
    const raw = bacaStorage(KEY_SNOOZE);
    if (!raw) return false;
    try {
      const data = JSON.parse(raw);
      return (
        data &&
        typeof data.version === "string" &&
        typeof data.until === "number" &&
        bandingkanVersi(data.version, latest) >= 0 &&
        Date.now() < data.until
      );
    } catch {
      return false;
    }
  }

  function aturSnooze(latest) {
    tulisStorage(
      KEY_SNOOZE,
      JSON.stringify({ version: latest, until: Date.now() + SNOOZE_MS })
    );
  }

  function perluSambutan() {
    const lastSeen = bacaStorage(KEY_LAST_SEEN);
    if (!lastSeen) return true; // Opsi B: tampil sekali bila penyimpanan masih kosong
    return bandingkanVersi(VERSI_APP, lastSeen) > 0;
  }

  function tandaiSudahDilihat() {
    tulisStorage(KEY_LAST_SEEN, VERSI_APP);
  }

  function buatIkonSvg(jenis) {
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    const attrs = {
      width: "16",
      height: "16",
      viewBox: "0 0 16 16",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.6",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true",
    };
    Object.entries(attrs).forEach(([k, v]) => svg.setAttribute(k, v));

    const tambah = (tag, p) => {
      const n = document.createElementNS(NS, tag);
      Object.entries(p).forEach(([k, v]) => n.setAttribute(k, String(v)));
      svg.appendChild(n);
    };

    if (jenis === "copy") {
      tambah("rect", { x: "5.5", y: "5.5", width: "8", height: "8", rx: "1.5" });
      tambah("path", { d: "M10.5 5.5V3.5a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2" });
    } else if (jenis === "check") {
      tambah("path", { d: "M3 8.5l3.2 3.2L13 4.8" });
    } else if (jenis === "external") {
      tambah("path", { d: "M9.5 2.5h4v4" });
      tambah("path", { d: "M13.5 2.5L7 9" });
      tambah("path", { d: "M12.5 9.5v3a1 1 0 0 1-1 1h-8a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1h3" });
    } else if (jenis === "refresh") {
      tambah("path", { d: "M13.5 8a5.5 5.5 0 1 1-1.6-3.9" });
      tambah("path", { d: "M13.5 2.5v3h-3" });
    } else if (jenis === "clock") {
      tambah("circle", { cx: "8", cy: "8", r: "5.5" });
      tambah("path", { d: "M8 5v3.2l2.1 1.3" });
    } else if (jenis === "close") {
      tambah("path", { d: "M4 4l8 8" });
      tambah("path", { d: "M12 4l-8 8" });
    } else {
      tambah("path", { d: "M3 8h10" });
      tambah("path", { d: "M9.2 4.2L13 8l-3.8 3.8" });
    }
    return svg;
  }

  function salinFallback(shadow, teks) {
    const ta = document.createElement("textarea");
    ta.value = teks;
    ta.setAttribute("readonly", "");
    ta.style.cssText = "position:fixed;top:-9999px;opacity:0;";
    shadow.appendChild(ta);
    ta.select();
    let berhasil = false;
    try {
      berhasil = document.execCommand("copy");
    } catch {
      berhasil = false;
    }
    ta.remove();
    return berhasil;
  }

  function buatStyle() {
    const style = document.createElement("style");
    style.textContent = `
      :host {
        all: initial;
        position: fixed;
        inset: 0;
        z-index: 2147483647;
        display: block;
        color-scheme: dark;
        pointer-events: auto;
      }

      :host(.is-toast) {
        pointer-events: none;
      }

      *, *::before, *::after {
        box-sizing: border-box;
      }

      .backdrop {
        position: fixed;
        inset: 0;
        overflow-y: auto;
        padding: 24px 16px;
        display: flex;
        align-items: center;
        justify-content: center;
        background-color: #0d0d0e;
        background-image: radial-gradient(ellipse 65% 40% at 50% 0%, rgba(229, 9, 20, 0.14), transparent 70%);
        font-family: "Segoe UI", system-ui, -apple-system, BlinkMacSystemFont, sans-serif;
        font-size: 15px;
        line-height: 1.5;
        color: #f5f5f7;
        animation: siFadeIn 180ms ease-out both;
      }

      .backdrop.is-welcome {
        background-color: rgba(13, 13, 14, 0.78);
        background-image: none;
      }

      .toast-wrap {
        position: fixed;
        right: 20px;
        bottom: 20px;
        width: min(380px, calc(100vw - 24px));
        max-height: calc(100vh - 32px);
        max-height: calc(100dvh - 32px);
        display: flex;
        flex-direction: column;
        pointer-events: none;
        font-family: "Segoe UI", system-ui, -apple-system, BlinkMacSystemFont, sans-serif;
        font-size: 14px;
        line-height: 1.45;
        color: #f5f5f7;
      }

      .dialog,
      .toast {
        background: #161618;
        border: 1px solid rgba(255, 255, 255, 0.1);
        border-radius: 12px;
        box-shadow: 0 24px 64px rgba(0, 0, 0, 0.65);
        overflow: hidden;
        animation: siLiftIn 220ms cubic-bezier(0.2, 0.8, 0.2, 1) both;
      }

      .dialog {
        width: 100%;
        max-width: 720px;
      }

      .dialog.is-welcome {
        max-width: 520px;
      }

      .toast {
        pointer-events: auto;
        overflow-y: auto;
      }

      .accent-rule {
        height: 3px;
        background: #e50914;
        flex-shrink: 0;
      }

      .header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 18px 28px;
        border-bottom: 1px solid rgba(255, 255, 255, 0.08);
      }

      .header.has-close {
        padding: 10px 12px 10px 24px;
      }

      .header.is-toast {
        padding: 8px 8px 8px 18px;
      }

      .brand {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-size: 15px;
        font-weight: 700;
        letter-spacing: -0.01em;
        color: #f5f5f7;
      }

      .header-right {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-shrink: 0;
      }

      .status-tag {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 3px 8px;
        border: 1px solid rgba(255, 107, 114, 0.35);
        border-radius: 4px;
        background: rgba(229, 9, 20, 0.12);
        color: #ff6b72;
        font-size: 12px;
        font-weight: 600;
        white-space: nowrap;
        flex-shrink: 0;
      }

      .status-tag.is-optional {
        border-color: rgba(255, 255, 255, 0.18);
        background: rgba(255, 255, 255, 0.08);
        color: #e4e4e7;
      }

      .status-tag.is-updated {
        border-color: rgba(110, 231, 160, 0.35);
        background: rgba(21, 115, 71, 0.22);
        color: #6ee7a0;
      }

      .status-dot {
        width: 6px;
        height: 6px;
        border-radius: 50%;
        background: #ff6b72;
      }

      .status-tag.is-optional .status-dot {
        background: #e50914;
      }

      .status-tag.is-updated .status-dot {
        background: #6ee7a0;
      }

      .icon-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 44px;
        height: 44px;
        padding: 0;
        flex-shrink: 0;
        background: transparent;
        border: 1px solid transparent;
        border-radius: 6px;
        color: #b3b3ba;
        cursor: pointer;
        transition: background-color 140ms ease, border-color 140ms ease, color 140ms ease;
      }

      .icon-btn:hover {
        background: rgba(255, 255, 255, 0.08);
        border-color: rgba(255, 255, 255, 0.12);
        color: #f5f5f7;
      }

      .icon-btn:active {
        background: rgba(255, 255, 255, 0.14);
      }

      .icon-btn:focus-visible {
        outline: 2px solid #ffffff;
        outline-offset: 2px;
      }

      .body {
        display: grid;
        grid-template-columns: 1.05fr 1fr;
        gap: 28px;
        padding: 28px;
        align-items: start;
      }

      .body-single {
        display: flex;
        flex-direction: column;
        gap: 18px;
        padding: 24px;
      }

      .toast-body {
        display: flex;
        flex-direction: column;
        gap: 12px;
        padding: 16px 18px 18px;
      }

      .title {
        margin: 0 0 10px;
        font-size: 26px;
        font-weight: 700;
        line-height: 1.2;
        letter-spacing: -0.02em;
        color: #f5f5f7;
      }

      .title.is-welcome {
        margin-bottom: 6px;
        font-size: 22px;
      }

      .toast-title {
        margin: 0;
        font-size: 17px;
        font-weight: 700;
        line-height: 1.25;
        letter-spacing: -0.01em;
        color: #f5f5f7;
      }

      .desc {
        margin: 0 0 22px;
        font-size: 15px;
        color: #b3b3ba;
        overflow-wrap: anywhere;
      }

      .desc.is-compact {
        margin: 0;
        font-size: 14px;
      }

      .toast-sub {
        margin: 4px 0 0;
        font-size: 13px;
        color: #b3b3ba;
        overflow-wrap: anywhere;
      }

      .version-strip {
        display: inline-flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 10px;
        padding: 10px 14px;
        background: #0e0e10;
        border: 1px solid rgba(255, 255, 255, 0.08);
        border-radius: 8px;
      }

      .ver-item {
        display: flex;
        flex-direction: column;
        gap: 2px;
      }

      .ver-label {
        font-size: 11px;
        color: #9898a1;
        font-weight: 500;
      }

      .ver-value {
        font-family: ui-monospace, "Cascadia Mono", Consolas, monospace;
        font-size: 15px;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
      }

      .ver-old {
        color: #9898a1;
        text-decoration: line-through;
      }

      .ver-new {
        color: #f5f5f7;
      }

      .ver-arrow {
        display: inline-flex;
        color: #9898a1;
        margin-top: 12px;
      }

      .notes-box {
        margin-top: 18px;
        padding: 12px 14px;
        background: #0e0e10;
        border: 1px solid rgba(255, 255, 255, 0.08);
        border-radius: 8px;
      }

      .notes-box.is-standalone {
        margin-top: 0;
      }

      .notes-heading {
        margin: 0 0 8px;
        font-size: 13px;
        font-weight: 600;
        color: #d4d4d8;
      }

      .notes-list {
        margin: 0;
        padding: 0;
        list-style: none;
        display: flex;
        flex-direction: column;
        gap: 8px;
        max-height: 150px;
        overflow-y: auto;
        font-size: 13.5px;
        color: #d4d4d8;
        overflow-wrap: anywhere;
      }

      .notes-list li {
        display: flex;
        align-items: flex-start;
        gap: 9px;
      }

      .notes-list li::before {
        content: "";
        width: 5px;
        height: 5px;
        margin-top: 8px;
        border-radius: 50%;
        background: #e50914;
        flex-shrink: 0;
      }

      .action-pane {
        display: flex;
        flex-direction: column;
        gap: 12px;
      }

      .field-label {
        display: block;
        font-size: 13px;
        font-weight: 600;
        color: #d4d4d8;
        margin-bottom: 6px;
      }

      .url-input {
        width: 100%;
        min-height: 44px;
        padding: 10px 12px;
        background: #0e0e10;
        border: 1px solid rgba(255, 255, 255, 0.14);
        border-radius: 8px;
        color: #e4e4e7;
        font-family: ui-monospace, "Cascadia Mono", Consolas, monospace;
        font-size: 13px;
        text-overflow: ellipsis;
        outline: none;
        transition: border-color 140ms ease;
      }

      .url-input:hover {
        border-color: rgba(255, 255, 255, 0.28);
      }

      .url-input:focus-visible {
        border-color: #f5f5f7;
        outline: 2px solid #ffffff;
        outline-offset: 2px;
      }

      .empty-notice {
        padding: 12px;
        border: 1px solid rgba(255, 107, 114, 0.35);
        border-radius: 8px;
        background: rgba(229, 9, 20, 0.08);
        color: #ff6b72;
        font-size: 13px;
        overflow-wrap: anywhere;
      }

      .btn-group {
        display: flex;
        flex-direction: column;
        gap: 10px;
      }

      .btn-row {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 8px;
      }

      .btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 7px;
        width: 100%;
        min-height: 44px;
        padding: 10px 14px;
        border-radius: 6px;
        font-family: inherit;
        font-size: 14px;
        font-weight: 600;
        line-height: 1.2;
        text-decoration: none;
        cursor: pointer;
        border: 1px solid transparent;
        transition: background-color 140ms ease, border-color 140ms ease, transform 80ms ease;
      }

      .btn:focus-visible {
        outline: 2px solid #ffffff;
        outline-offset: 2px;
      }

      .btn:active:not(:disabled) {
        transform: translateY(1px);
      }

      .btn-primary {
        background: #e50914;
        color: #ffffff;
      }

      .btn-primary:hover:not(:disabled) {
        background: #c70812;
      }

      .btn-primary.is-copied {
        background: #157347;
        color: #ffffff;
      }

      .btn-primary.is-copied:hover:not(:disabled) {
        background: #12613c;
      }

      .btn-secondary {
        background: #232327;
        border-color: rgba(255, 255, 255, 0.14);
        color: #f5f5f7;
      }

      .btn-secondary:hover:not(:disabled) {
        background: #2e2e33;
        border-color: rgba(255, 255, 255, 0.28);
        text-decoration: underline;
      }

      .btn:disabled {
        background: #27272a;
        border-color: rgba(255, 255, 255, 0.08);
        color: #9898a1;
        cursor: not-allowed;
        text-decoration: none;
      }

      .feedback {
        min-height: 20px;
        margin: 0;
        font-size: 13px;
        color: #b3b3ba;
        overflow-wrap: anywhere;
      }

      .feedback.is-error {
        color: #ff6b72;
      }

      .feedback.is-ok {
        color: #6ee7a0;
      }

      .footer {
        padding: 14px 28px;
        border-top: 1px solid rgba(255, 255, 255, 0.08);
        background: #121214;
        color: #9898a1;
        font-size: 13px;
      }

      .footer.is-compact {
        padding: 12px 24px;
      }

      @keyframes siFadeIn {
        from { opacity: 0; }
        to { opacity: 1; }
      }

      @keyframes siLiftIn {
        from { opacity: 0; transform: translateY(8px); }
        to { opacity: 1; transform: translateY(0); }
      }

      @media (max-width: 640px) {
        .backdrop {
          padding: 16px 12px;
          align-items: flex-start;
        }

        .toast-wrap {
          left: 12px;
          right: 12px;
          bottom: 12px;
          width: auto;
          max-height: calc(100vh - 24px);
          max-height: calc(100dvh - 24px);
        }

        .header {
          padding: 14px 20px;
        }

        .header.has-close {
          padding: 10px 10px 10px 20px;
        }

        .body {
          grid-template-columns: 1fr;
          gap: 22px;
          padding: 20px;
        }

        .body-single {
          padding: 20px;
        }

        .title {
          font-size: 22px;
        }

        .footer {
          padding: 12px 20px;
        }
      }

      @media (max-width: 390px) {
        .btn-row {
          grid-template-columns: 1fr;
        }
      }

      @media (prefers-reduced-motion: reduce) {
        .backdrop,
        .dialog,
        .toast {
          animation: none;
        }

        .btn,
        .url-input,
        .icon-btn {
          transition: none;
        }
      }
    `;
    return style;
  }

  function bersihkanHost() {
    if (resetTimer) {
      clearTimeout(resetTimer);
      resetTimer = null;
    }
    if (keyHandler) {
      document.removeEventListener("keydown", keyHandler, true);
      keyHandler = null;
    }
    if (aktifHost) {
      aktifHost.remove();
      aktifHost = null;
    }
  }

  function bukaKunci() {
    if (guardTimer) {
      clearInterval(guardTimer);
      guardTimer = null;
    }
    if (guardObserver) {
      guardObserver.disconnect();
      guardObserver = null;
    }
    bodyObserved = false;
    aktifMode = null;
    bersihkanHost();
    if (prevOverflow !== null && document.documentElement) {
      if (prevOverflow.value) {
        document.documentElement.style.setProperty("overflow", prevOverflow.value, prevOverflow.priority);
      } else {
        document.documentElement.style.removeProperty("overflow");
      }
      prevOverflow = null;
    }
    if (document.body && prevBodyInert !== null) {
      document.body.inert = prevBodyInert;
      prevBodyInert = null;
    }
    prevFocus = null;
  }

  function simpanStateHalaman() {
    if (prevOverflow === null && document.documentElement) {
      prevOverflow = {
        value: document.documentElement.style.getPropertyValue("overflow"),
        priority: document.documentElement.style.getPropertyPriority("overflow"),
      };
    }
    if (document.body && prevBodyInert === null) prevBodyInert = Boolean(document.body.inert);
    if (prevFocus === null) prevFocus = document.activeElement;
  }

  function buatElemen(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  }

  function buatTombolIsi(el, jenisIkon, label) {
    el.replaceChildren(buatIkonSvg(jenisIkon));
    if (label) {
      const span = document.createElement("span");
      span.textContent = label;
      el.appendChild(span);
    }
  }

  function buatKotakCatatan(judul, daftar, standalone) {
    const box = buatElemen("div", standalone ? "notes-box is-standalone" : "notes-box");
    if (judul) box.appendChild(buatElemen("div", "notes-heading", judul));
    if (!daftar.length) {
      box.appendChild(
        buatElemen("p", "desc is-compact", "Tidak ada catatan perubahan tertulis untuk versi ini.")
      );
      return box;
    }
    const ul = buatElemen("ul", "notes-list");
    for (const teks of daftar) {
      ul.appendChild(buatElemen("li", "", teks));
    }
    box.appendChild(ul);
    return box;
  }

  function pasangAksiSalin(shadow, copyBtn, urlInput, feedback, safeUrl, pesanOk) {
    const aturStatus = (ok) => {
      if (resetTimer) clearTimeout(resetTimer);
      if (ok) {
        copyBtn.classList.add("is-copied");
        buatTombolIsi(copyBtn, "check", "Tersalin, buka di browser");
        feedback.className = "feedback is-ok";
        feedback.textContent = pesanOk;
        resetTimer = setTimeout(() => {
          copyBtn.classList.remove("is-copied");
          buatTombolIsi(copyBtn, "copy", "Salin link download");
          feedback.className = "feedback";
          feedback.textContent = "";
        }, 3500);
      } else {
        copyBtn.classList.remove("is-copied");
        buatTombolIsi(copyBtn, "copy", "Coba salin lagi");
        if (urlInput) {
          urlInput.focus();
          urlInput.select();
        }
        feedback.className = "feedback is-error";
        feedback.textContent = urlInput
          ? "Gagal menyalin otomatis. Teks link sudah dipilih, tekan Ctrl+C."
          : "Gagal menyalin otomatis. Buka lewat tombol halaman rilis.";
      }
    };

    copyBtn.addEventListener("click", () => {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        navigator.clipboard
          .writeText(safeUrl)
          .then(() => aturStatus(true))
          .catch(() => aturStatus(salinFallback(shadow, safeUrl)));
      } else {
        aturStatus(salinFallback(shadow, safeUrl));
      }
    });
  }

  function pasangFocusTrap(shadow, izinkanEscape, onEscape) {
    keyHandler = (e) => {
      if (!aktifHost) return;
      if (izinkanEscape && e.key === "Escape") {
        e.preventDefault();
        onEscape();
        return;
      }
      if (e.key !== "Tab") return;
      const focusables = [...shadow.querySelectorAll("button:not(:disabled), a[href], input:not(:disabled)")];
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const current = shadow.activeElement;
      if (e.shiftKey && (current === first || !current)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (current === last || !current)) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", keyHandler, true);
  }

  function tampilkanKunciWajib(status) {
    const safeUrl = urlAman(status.url);
    simpanStateHalaman();
    bersihkanHost();

    const host = document.createElement("div");
    host.id = HOST_ID;
    const shadow = host.attachShadow({ mode: "open" });

    const backdrop = buatElemen("div", "backdrop");
    const dialog = buatElemen("div", "dialog");
    dialog.setAttribute("role", "alertdialog");
    dialog.setAttribute("aria-modal", "true");
    dialog.setAttribute("aria-labelledby", "si-update-title");
    dialog.setAttribute("aria-describedby", "si-update-desc");

    const header = buatElemen("div", "header");
    const brand = buatElemen("div", "brand", "StreamingIndonesia");
    const statusTag = buatElemen("span", "status-tag");
    const statusDot = buatElemen("span", "status-dot");
    statusDot.setAttribute("aria-hidden", "true");
    statusTag.append(statusDot, document.createTextNode("Update wajib"));
    header.append(brand, statusTag);

    const body = buatElemen("div", "body");

    const infoPane = buatElemen("div", "info-pane");
    const title = buatElemen("h1", "title", "Versi baru sudah tersedia");
    title.id = "si-update-title";
    const desc = buatElemen(
      "p",
      "desc",
      "Versi yang terpasang saat ini perlu diperbarui ke versi minimum agar aplikasi dapat dipakai kembali."
    );
    desc.id = "si-update-desc";

    const versionStrip = buatElemen("div", "version-strip");
    versionStrip.setAttribute(
      "aria-label",
      `Perubahan versi dari ${formatVersi(VERSI_APP)} ke ${formatVersi(status.minimum)}`
    );

    const oldBox = buatElemen("div", "ver-item");
    oldBox.append(
      buatElemen("span", "ver-label", "Terpasang"),
      buatElemen("span", "ver-value ver-old", formatVersi(VERSI_APP))
    );
    const arrowBox = buatElemen("span", "ver-arrow");
    arrowBox.appendChild(buatIkonSvg("arrow"));
    const newBox = buatElemen("div", "ver-item");
    newBox.append(
      buatElemen("span", "ver-label", "Minimum"),
      buatElemen("span", "ver-value ver-new", formatVersi(status.minimum))
    );

    versionStrip.append(oldBox, arrowBox, newBox);
    infoPane.append(title, desc, versionStrip);

    if (status.notes.length) {
      infoPane.appendChild(buatKotakCatatan("Yang berubah", status.notes, false));
    }

    const actionPane = buatElemen("div", "action-pane");
    const btnGroup = buatElemen("div", "btn-group");
    const feedback = buatElemen("p", "feedback");
    feedback.setAttribute("role", "status");
    feedback.setAttribute("aria-live", "polite");

    let initialFocusEl = null;

    if (safeUrl) {
      const fieldWrap = document.createElement("div");
      const label = buatElemen("label", "field-label", "Link unduhan");
      label.setAttribute("for", "si-url-input");

      const urlInput = buatElemen("input", "url-input");
      urlInput.id = "si-url-input";
      urlInput.type = "text";
      urlInput.readOnly = true;
      urlInput.value = safeUrl;
      urlInput.addEventListener("click", () => urlInput.select());
      fieldWrap.append(label, urlInput);

      const copyBtn = buatElemen("button", "btn btn-primary");
      copyBtn.type = "button";
      buatTombolIsi(copyBtn, "copy", "Salin link download");
      pasangAksiSalin(
        shadow,
        copyBtn,
        urlInput,
        feedback,
        safeUrl,
        "Link sudah disalin. Tempel di browser untuk mengunduh installer terbaru."
      );

      const openLink = buatElemen("a", "btn btn-secondary");
      openLink.href = safeUrl;
      openLink.target = "_blank";
      openLink.rel = "noopener noreferrer";
      buatTombolIsi(openLink, "external", "Buka halaman rilis");

      btnGroup.append(copyBtn, openLink);
      actionPane.append(fieldWrap, btnGroup, feedback);
      initialFocusEl = copyBtn;
    } else {
      const notice = buatElemen(
        "div",
        "empty-notice",
        "Link unduhan belum tersedia atau tidak valid di version.json. Periksa kembali nanti."
      );

      const retryBtn = buatElemen("button", "btn btn-primary");
      retryBtn.type = "button";
      buatTombolIsi(retryBtn, "refresh", "Cek ulang");

      const copyDisabled = buatElemen("button", "btn btn-secondary");
      copyDisabled.type = "button";
      copyDisabled.disabled = true;
      buatTombolIsi(copyDisabled, "copy", "Salin link download");

      retryBtn.addEventListener("click", () => {
        retryBtn.disabled = true;
        buatTombolIsi(retryBtn, "refresh", "Memeriksa...");
        feedback.className = "feedback";
        feedback.textContent = "Menghubungi server pembaruan...";

        ambilStatusVersi()
          .then((baru) => {
            if (bandingkanVersi(VERSI_APP, baru.minimum) >= 0) {
              bukaKunci();
              cekSetelahTidakWajib(baru);
            } else {
              tampilkanKunciWajib(baru);
            }
          })
          .catch(() => {
            retryBtn.disabled = false;
            buatTombolIsi(retryBtn, "refresh", "Cek ulang");
            feedback.className = "feedback is-error";
            feedback.textContent = "Gagal menghubungi server. Periksa koneksi internet lalu coba lagi.";
          });
      });

      btnGroup.append(retryBtn, copyDisabled);
      actionPane.append(notice, btnGroup, feedback);
      initialFocusEl = retryBtn;
    }

    body.append(infoPane, actionPane);

    const footer = buatElemen(
      "div",
      "footer",
      "Salin link lalu tempel di browser untuk mengunduh installer (.exe atau .msi). Setelah selesai, tutup aplikasi ini lalu jalankan installer terbaru."
    );

    dialog.append(buatElemen("div", "accent-rule"), header, body, footer);
    backdrop.appendChild(dialog);
    shadow.append(buatStyle(), backdrop);

    aktifHost = host;
    aktifMode = "wajib";
    sinkronKunci();
    pasangPenjagaKunci();

    pasangFocusTrap(shadow, false, null);

    setTimeout(() => {
      if (initialFocusEl && initialFocusEl.isConnected) initialFocusEl.focus();
    }, 0);
  }

  function tampilkanSambutan(onTutup) {
    simpanStateHalaman();
    bersihkanHost();

    const host = document.createElement("div");
    host.id = HOST_ID;
    const shadow = host.attachShadow({ mode: "open" });

    const backdrop = buatElemen("div", "backdrop is-welcome");
    const dialog = buatElemen("div", "dialog is-welcome");
    dialog.setAttribute("role", "dialog");
    dialog.setAttribute("aria-modal", "true");
    dialog.setAttribute("aria-labelledby", "si-welcome-title");
    dialog.setAttribute("aria-describedby", "si-welcome-desc");

    const tutup = () => {
      tandaiSudahDilihat();
      const fokusSebelumnya = prevFocus;
      bukaKunci();
      if (fokusSebelumnya && typeof fokusSebelumnya.focus === "function") {
        try {
          fokusSebelumnya.focus();
        } catch {}
      }
      if (typeof onTutup === "function") onTutup();
    };

    const header = buatElemen("div", "header has-close");
    const brand = buatElemen("div", "brand", "StreamingIndonesia");
    const right = buatElemen("div", "header-right");

    const tag = buatElemen("span", "status-tag is-updated");
    const dot = buatElemen("span", "status-dot");
    dot.setAttribute("aria-hidden", "true");
    tag.append(dot, document.createTextNode("Sudah diperbarui"));

    const closeBtn = buatElemen("button", "icon-btn");
    closeBtn.type = "button";
    closeBtn.setAttribute("aria-label", "Tutup pemberitahuan");
    buatTombolIsi(closeBtn, "close", "");
    closeBtn.addEventListener("click", tutup);

    right.append(tag, closeBtn);
    header.append(brand, right);

    const body = buatElemen("div", "body-single");
    const headingWrap = document.createElement("div");
    const title = buatElemen("h1", "title is-welcome", `Selamat datang di ${formatVersi(VERSI_APP)}`);
    title.id = "si-welcome-title";
    const desc = buatElemen(
      "p",
      "desc is-compact",
      "Berikut perubahan pada versi yang sekarang terpasang:"
    );
    desc.id = "si-welcome-desc";
    headingWrap.append(title, desc);

    const notesBox = buatKotakCatatan("Apa yang baru", CATATAN_RILIS, true);

    const okBtn = buatElemen("button", "btn btn-primary", "Mulai pakai");
    okBtn.type = "button";
    okBtn.addEventListener("click", tutup);

    body.append(headingWrap, notesBox, okBtn);

    const footer = buatElemen(
      "div",
      "footer is-compact",
      "Pemberitahuan ini hanya muncul satu kali per versi di domain ini."
    );

    dialog.append(buatElemen("div", "accent-rule"), header, body, footer);
    backdrop.appendChild(dialog);
    shadow.append(buatStyle(), backdrop);

    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) tutup();
    });

    aktifHost = host;
    aktifMode = "sambutan";
    sinkronKunci();
    pasangPenjagaKunci();

    pasangFocusTrap(shadow, true, tutup);

    setTimeout(() => {
      if (okBtn.isConnected) okBtn.focus();
    }, 0);
  }

  function tampilkanBannerOpsional(status) {
    const safeUrl = urlAman(status.url);
    bersihkanHost();

    const host = document.createElement("div");
    host.id = HOST_ID;
    host.classList.add("is-toast");
    const shadow = host.attachShadow({ mode: "open" });

    const wrap = buatElemen("div", "toast-wrap");
    const toast = buatElemen("div", "toast");
    toast.setAttribute("role", "region");
    toast.setAttribute("aria-label", `Pembaruan versi ${formatVersi(status.latest)} tersedia`);

    const tunda = () => {
      aturSnooze(status.latest);
      bersihkanHost();
    };

    const header = buatElemen("div", "header is-toast");
    const brand = buatElemen("div", "brand", "StreamingIndonesia");
    const right = buatElemen("div", "header-right");

    const tag = buatElemen("span", "status-tag is-optional");
    const dot = buatElemen("span", "status-dot");
    dot.setAttribute("aria-hidden", "true");
    tag.append(dot, document.createTextNode("Versi baru"));

    const closeBtn = buatElemen("button", "icon-btn");
    closeBtn.type = "button";
    closeBtn.setAttribute("aria-label", "Tunda pengingat 24 jam");
    buatTombolIsi(closeBtn, "close", "");
    closeBtn.addEventListener("click", tunda);

    right.append(tag, closeBtn);
    header.append(brand, right);

    const body = buatElemen("div", "toast-body");

    const headingWrap = document.createElement("div");
    headingWrap.append(
      buatElemen("h2", "toast-title", `Tersedia ${formatVersi(status.latest)}`),
      buatElemen(
        "p",
        "toast-sub",
        `Terpasang ${formatVersi(VERSI_APP)}. Kamu tetap bisa lanjut menonton.`
      )
    );
    body.appendChild(headingWrap);

    if (status.notes.length) {
      body.appendChild(buatKotakCatatan("", status.notes, true));
    }

    const feedback = buatElemen("p", "feedback");
    feedback.setAttribute("role", "status");
    feedback.setAttribute("aria-live", "polite");

    const btnGroup = buatElemen("div", "btn-group");

    if (safeUrl) {
      const copyBtn = buatElemen("button", "btn btn-primary");
      copyBtn.type = "button";
      buatTombolIsi(copyBtn, "copy", "Salin link download");
      pasangAksiSalin(
        shadow,
        copyBtn,
        null,
        feedback,
        safeUrl,
        "Tersalin. Tempel di browser untuk mengunduh versi terbaru."
      );

      const row = buatElemen("div", "btn-row");
      const openLink = buatElemen("a", "btn btn-secondary");
      openLink.href = safeUrl;
      openLink.target = "_blank";
      openLink.rel = "noopener noreferrer";
      buatTombolIsi(openLink, "external", "Buka rilis");

      const snoozeBtn = buatElemen("button", "btn btn-secondary");
      snoozeBtn.type = "button";
      buatTombolIsi(snoozeBtn, "clock", "Nanti saja");
      snoozeBtn.addEventListener("click", tunda);

      row.append(openLink, snoozeBtn);
      btnGroup.append(copyBtn, row);
    } else {
      const notice = buatElemen(
        "div",
        "empty-notice",
        "Link unduhan belum valid di version.json."
      );
      body.appendChild(notice);

      const retryBtn = buatElemen("button", "btn btn-primary");
      retryBtn.type = "button";
      buatTombolIsi(retryBtn, "refresh", "Cek ulang");
      retryBtn.addEventListener("click", () => {
        retryBtn.disabled = true;
        buatTombolIsi(retryBtn, "refresh", "Memeriksa...");
        feedback.className = "feedback";
        feedback.textContent = "Memeriksa ulang version.json...";

        ambilStatusVersi()
          .then((baru) => {
            if (bandingkanVersi(VERSI_APP, baru.minimum) < 0) {
              tampilkanKunciWajib(baru);
            } else if (bandingkanVersi(VERSI_APP, baru.latest) < 0) {
              tampilkanBannerOpsional(baru);
            } else {
              bersihkanHost();
            }
          })
          .catch(() => {
            retryBtn.disabled = false;
            buatTombolIsi(retryBtn, "refresh", "Cek ulang");
            feedback.className = "feedback is-error";
            feedback.textContent = "Gagal menghubungi server. Coba lagi nanti.";
          });
      });

      const snoozeBtn = buatElemen("button", "btn btn-secondary");
      snoozeBtn.type = "button";
      buatTombolIsi(snoozeBtn, "clock", "Nanti saja");
      snoozeBtn.addEventListener("click", tunda);

      btnGroup.append(retryBtn, snoozeBtn);
    }

    body.append(btnGroup, feedback);
    toast.append(buatElemen("div", "accent-rule"), header, body);
    wrap.appendChild(toast);
    shadow.append(buatStyle(), wrap);

    // Escape hanya menutup toast saat fokus sedang di dalam toast
    toast.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        tunda();
      }
    });

    aktifHost = host;
    aktifMode = "toast";
    sinkronKunci();
  }

  function decodeBase64Utf8(b64) {
    const bin = atob(String(b64 || "").replace(/\s+/g, ""));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return new TextDecoder("utf-8").decode(bytes);
  }

  function normalisasiStatus(d, source, endpoint) {
    if (!d || typeof d.minimum !== "string" || !d.minimum.trim()) {
      throw new Error("Format version.json tidak valid (field minimum kosong/bukan string)");
    }
    const min = d.minimum.trim();
    const latestRaw =
      typeof d.latest === "string" && d.latest.trim() ? d.latest.trim() : min;
    const latest = bandingkanVersi(latestRaw, min) >= 0 ? latestRaw : min;
    return {
      minimum: min,
      latest,
      url: d.url,
      notes: bersihkanCatatan(d.notes),
      source,
      endpoint,
    };
  }

  function simpanCacheStatus(status) {
    tulisStorage(
      KEY_LAST_STATUS,
      JSON.stringify({
        minimum: status.minimum,
        latest: status.latest,
        url: status.url,
        notes: status.notes,
        savedAt: Date.now(),
      })
    );
  }

  function bacaCacheStatus() {
    const raw = bacaStorage(KEY_LAST_STATUS);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      return normalisasiStatus(parsed, "cache-fallback", "localStorage");
    } catch {
      return null;
    }
  }

  async function fetchDenganTimeout(url) {
    const fn =
      window.SI && typeof window.SI.nativeFetch === "function"
        ? window.SI.nativeFetch
        : typeof window.fetch === "function"
        ? window.fetch.bind(window)
        : null;
    if (!fn) throw new Error("fetch tidak tersedia");

    const ctrl = typeof AbortController === "function" ? new AbortController() : null;
    const tid = ctrl ? setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS) : null;
    try {
      return await fn(url, {
        cache: "no-store",
        mode: "cors",
        credentials: "omit",
        signal: ctrl ? ctrl.signal : undefined,
      });
    } finally {
      if (tid) clearTimeout(tid);
    }
  }

  async function ambilStatusVersi() {
    updateState.phase = "fetching";
    updateState.errors = [];

    const endpoints = [
      {
        name: "raw.githubusercontent.com",
        url: `${CEK_URL}?t=${Date.now()}`,
        parse: (r) => r.json(),
      },
      {
        name: "api.github.com",
        url: `${API_URL}&t=${Date.now()}`,
        parse: async (r) => {
          const meta = await r.json();
          if (!meta || typeof meta.content !== "string") {
            throw new Error("Format respons GitHub API tidak valid");
          }
          return JSON.parse(decodeBase64Utf8(meta.content));
        },
      },
    ];

    for (const ep of endpoints) {
      try {
        const res = await fetchDenganTimeout(ep.url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await ep.parse(res);
        const status = normalisasiStatus(json, "network", ep.name);
        simpanCacheStatus(status);
        updateState.endpoint = ep.name;
        updateState.source = "network";
        updateState.status = status;
        return status;
      } catch (err) {
        const msg = `${ep.name}: ${err && err.message ? err.message : String(err)}`;
        updateState.errors.push(msg);
        console.warn("[SI UpdateGate] Endpoint gagal ->", msg);
      }
    }

    const cached = bacaCacheStatus();
    if (cached) {
      updateState.endpoint = cached.endpoint;
      updateState.source = cached.source;
      updateState.status = cached;
      console.warn("[SI UpdateGate] Memakai status cache lokal:", cached);
      return cached;
    }

    throw new Error(`Semua endpoint gagal: ${updateState.errors.join(" | ")}`);
  }

  function cekSetelahTidakWajib(status) {
    const adaOpsional =
      bandingkanVersi(VERSI_APP, status.latest) < 0 &&
      !sedangDisnooze(status.latest);

    if (perluSambutan()) {
      tampilkanSambutan(() => {
        if (adaOpsional) tampilkanBannerOpsional(status);
      });
    } else if (adaOpsional) {
      tampilkanBannerOpsional(status);
    }
  }

  function terapkanStatusVersi(status) {
    const wajib = bandingkanVersi(VERSI_APP, status.minimum) < 0;
    updateState.shouldBlock = wajib;
    updateState.phase = wajib ? "blocked" : "allowed";

    saatRootSiap(() => {
      try {
        if (wajib) {
          tampilkanKunciWajib(status);
          return;
        }
        cekSetelahTidakWajib(status);
      } catch (err) {
        updateState.renderError = err && err.message ? err.message : String(err);
        console.error("[SI UpdateGate] Gagal merender overlay:", err);
      }
    });
  }

  ambilStatusVersi()
    .then(terapkanStatusVersi)
    .catch((err) => {
      updateState.phase = "offline-or-blocked";
      console.warn("[SI UpdateGate] Cek versi gagal total:", err && err.message ? err.message : err);
      saatRootSiap(() => {
        try {
          if (perluSambutan()) tampilkanSambutan();
        } catch (renderErr) {
          console.error("[SI UpdateGate] Gagal merender sambutan:", renderErr);
        }
      });
    });
})();
