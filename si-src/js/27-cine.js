(() => {
  "use strict";
  if (window.__siCinehubAdblock) return;
  window.__siCinehubAdblock = true;

  const CFG = {
    hosts: ["cinehub.top", "vidy.st"],
    block: [
      "1xlite-59596.com",
      "5gyw.wlk6voqrp6pct3jgom66.cfd",
      "918754.toplakehorizon.com",
      "aarems.org",
      "analytics.tiktok.com",
      "asiafilm.org",
      "bancadeltempoidea.org",
      "bramble-finch.com",
      "dealshik.com",
      "directyp.org",
      "hk4dtop12.win",
      "hu.larkedoctect.cyou",
      "irinentneralled.com",
      "lantern.roeye.com",
      "link.tokyo88link.beauty",
      "linkfast.vip",
      "noxiousback.com",
      "pixel.tapad.com",
      "redir.juicyads.com",
      "s.viieuvkf.com",
      "sea.banggood.com",
      "slot-era88.info",
      "stats.g.doubleclick.net",
      "v3.traincdn.com"
    ],
    allow: [
      "cinehub.top",
      "vidy.st",
      "www.vidy.st",
      "www.youtube-nocookie.com"
    ],
    strictPopup: true,
    killOverlay: true,
    modalPattern:
      "18\\s*tahun|over\\s*18|age[- ]restricted|konfirmasikan\\s+usia|confirm\\s+your\\s+age|perbarui\\s+browser|update\\s+your\\s+browser|verify\\s+you\\s+are\\s+human|install\\s+vpn|deposit\\s+cepat|tanpa\\s+potongan",
    blockServiceWorkers: [
      "/domain/domain-sw.js",
      "/service-worker.min.js"
    ]
  };

  const hostNow = location.hostname.toLowerCase();
  const inList = (host, list) =>
    Boolean(host) && list.some((d) => host === d || host.endsWith("." + d));

  if (!inList(hostNow, CFG.hosts)) return;

  const urlOf = (raw) => {
    try { return new URL(String(raw || ""), location.href); }
    catch (_) { return null; }
  };
  const isBlocked = (raw) => {
    const u = urlOf(raw);
    return Boolean(u && u.hostname && inList(u.hostname.toLowerCase(), CFG.block));
  };
  const isBadPopup = (raw) => {
    if (isBlocked(raw)) return true;
    if (!CFG.strictPopup) return false;
    const u = urlOf(raw);
    if (!raw || !u || u.protocol === "about:") return true;
    if (!/^https?:$/.test(u.protocol)) return false;
    const h = u.hostname.toLowerCase();
    return h !== hostNow && !inList(h, CFG.allow);
  };

  // Blokir popup / popunder / tab baru
  const origOpen = window.open;
  window.open = function (url) {
    if (isBadPopup(url)) return null;
    return origOpen.apply(this, arguments);
  };

  const origAClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    const targetBlank = String(this.target || "").toLowerCase() === "_blank";
    if (targetBlank ? isBadPopup(this.href) : isBlocked(this.href)) return;
    return origAClick.apply(this, arguments);
  };

  const origSubmit = HTMLFormElement.prototype.submit;
  HTMLFormElement.prototype.submit = function () {
    const targetBlank = String(this.target || "").toLowerCase() === "_blank";
    if (targetBlank ? isBadPopup(this.action) : isBlocked(this.action)) return;
    return origSubmit.apply(this, arguments);
  };

  const stopBadLink = (e) => {
    const a = e.target && e.target.closest ? e.target.closest("a[href]") : null;
    if (!a) return;
    const targetBlank = String(a.target || "").toLowerCase() === "_blank";
    if (isBlocked(a.href) || (targetBlank && isBadPopup(a.href))) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  };
  window.addEventListener("click", stopBadLink, true);
  window.addEventListener("auxclick", stopBadLink, true);

  // Blokir inject script & iframe iklan
  for (const Cls of [HTMLScriptElement, HTMLIFrameElement]) {
    const desc = Object.getOwnPropertyDescriptor(Cls.prototype, "src");
    if (desc && desc.set) {
      Object.defineProperty(Cls.prototype, "src", {
        configurable: true,
        enumerable: desc.enumerable,
        get: desc.get,
        set(v) {
          if (!isBlocked(v)) desc.set.call(this, v);
        }
      });
    }
    const origSetAttr = Cls.prototype.setAttribute;
    Cls.prototype.setAttribute = function (name, value) {
      if (String(name).toLowerCase() === "src" && isBlocked(value)) return;
      return origSetAttr.call(this, name, value);
    };
  }

  // Blokir Service Worker iklan
  if (CFG.blockServiceWorkers.length && navigator.serviceWorker) {
    const sw = navigator.serviceWorker;
    const origRegister = sw.register.bind(sw);
    sw.register = (url, opts) => {
      const u = urlOf(url);
      if (u && CFG.blockServiceWorkers.includes(u.pathname)) {
        return Promise.reject(new DOMException("Blocked by SI Adblock", "SecurityError"));
      }
      return origRegister(url, opts);
    };
  }

  // Sapu overlay clickjack & modal palsu (pakai data-si-hidden agar tidak merusak React)
  const hide = (el) => {
    if (el.dataset.siHidden === "1") return;
    el.dataset.siHidden = "1";
    el.style.setProperty("display", "none", "important");
    el.style.setProperty("pointer-events", "none", "important");
  };
  const modalRe = CFG.modalPattern ? new RegExp(CFG.modalPattern, "i") : null;

  const sweep = () => {
    for (const el of document.querySelectorAll("script[src], iframe[src]")) {
      if (isBlocked(el.getAttribute("src"))) el.remove();
    }
    if (!CFG.killOverlay && !modalRe) return;
    for (const el of document.querySelectorAll("div, section, aside, a, ins, dialog")) {
      if (el.dataset.siHidden === "1") continue;
      const st = getComputedStyle(el);
      if (st.display === "none" || (st.position !== "fixed" && st.position !== "absolute")) continue;
      if (el.querySelector("video, iframe")) continue;

      const z = parseInt(st.zIndex, 10) || 0;
      const text = (el.textContent || "").replace(/\s+/g, " ").trim();

      if (modalRe && (z >= 10 || el.tagName === "DIALOG") && text.length <= 500 && modalRe.test(text)) {
        hide(el);
        continue;
      }

      if (!CFG.killOverlay) continue;
      const r = el.getBoundingClientRect();
      if (r.width < innerWidth * 0.45 || r.height < innerHeight * 0.45) continue;

      const rdata = (el.getAttribute("style") || "").includes("--rdata:");
      const clear = /transparent|,\s*0\)$/.test(st.backgroundColor);
      const invisible =
        Number(st.opacity) <= 0.05 ||
        (clear && !text && !el.querySelector("img, button, input, svg, canvas"));

      if (rdata || (z >= 1000 && invisible && st.pointerEvents !== "none")) {
        hide(el);
      }
    }
  };

  let timer = 0;
  const schedule = () => {
    if (!timer) timer = setTimeout(() => { timer = 0; sweep(); }, 200);
  };
  new MutationObserver(schedule).observe(document, { childList: true, subtree: true });
  document.addEventListener("DOMContentLoaded", schedule);
  window.addEventListener("load", schedule);
  schedule();
})();
