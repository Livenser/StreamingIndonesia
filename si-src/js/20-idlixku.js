(function () {
  'use strict';

  // Saat digabung ke adblock.js, @match Tampermonkey tidak aktif sehingga guard hostname wajib ada.
  if (!/(?:^|\.)idlix(?:ku)?\./i.test(location.hostname)) return;
  if (window.__SI_IDLIX_LOADED__) return;
  window.__SI_IDLIX_LOADED__ = true;

  const AD_HOSTS = [
    'cutt.ly', 'bit.ly', 'tinyurl.com', 't.ly', 'rb.gy', 'shorturl.at',
    's.id', 'gg.gg', 'linktr.ee', 'popads.net', 'popcash.net',
    'adsterra.com', 'effectivegatecpm.com', 'highperformanceformat.com',
    'profitablegatecpm.com', 'propellerads.com', 'clickadu.com',
    'exoclick.com', 'juicyads.com', 'doubleclick.net',
    'googlesyndication.com', 'googleadservices.com', 'histats.com'
  ];

  const PROMO_RE = /(?:cutt\.ly|bit\.ly|tinyurl\.com|t\.ly|rb\.gy|shorturl\.at|s\.id|gg\.gg|qq288|idlix288|slotgacor|slot\d+|gacor|maxwin|togel|casino|sbobet|judi|poker\d+|pragmatic|zeus\d*|deposit|bonus\s*member)/i;
  const AD_VIDEO_SRC_RE = /(?:preroll|pre-roll|midroll|vast|ima3|doubleclick|googlesyndication|qq288|idlix288|adbreak|sponsor|promo[_-]?video|\/ads?\/|iklan)/i;
  const AD_BADGE_RE = /^(?:iklan|ad|ads|advertisement|sponsor(?:ed)?)(?:\s*[:•|·\-]?\s*\d+\s*(?:dtk|detik|s|sec))?$/i;
  const AD_TIME_RE = /\b\d{1,3}\s*(?:dtk|detik)\b/i;
  const SKIP_WAIT_RE = /(?:lewati\s+dalam\s+\d+|skip\s+(?:ad\s+)?in\s+\d+|bisa\s+dilewati\s+dalam\s+\d+)/i;
  const SKIP_READY_RE = /^(?:lewati\s+iklan|lewati\s+sekarang|lewati|skip\s+ad|skip\s+ads|skip\s+now|skip|tutup\s+iklan|close\s+ad)$/i;
  const SKIP_EXCLUDE_RE = /(?:intro|outro|opening|ending|recap|kredit|credit)/i;
  const YOUTUBE_RE = /(?:^|\.)(?:youtube\.com|youtu\.be)$/i;

  const AD_PLAYBACK_RATE = 16;
  const MAX_AD_SEC = 150;
  const MIN_EPISODE_SEC = 180;
  const POLL_MS = 250;

  const videoStates = new WeakMap();
  let lastAdUiAt = 0;
  let lastSkipClickAt = 0;

  function markIdlixRoot() {
    const root = document.documentElement;
    if (root && root.getAttribute('data-si-idlix') !== '1') {
      root.setAttribute('data-si-idlix', '1');
    }
  }

  function parseUrl(raw) {
    if (raw == null) return null;
    const str = String(raw);
    if (!str || str.startsWith('blob:') || str.startsWith('data:') || str.startsWith('javascript:')) {
      return null;
    }
    try {
      return new URL(str, location.href);
    } catch {
      return null;
    }
  }

  function isBlockedHost(raw) {
    const u = parseUrl(raw);
    if (!u) return false;
    const host = u.hostname.toLowerCase();
    return host.includes('qq288') || host.includes('idlix288') ||
      AD_HOSTS.some((h) => host === h || host.endsWith('.' + h));
  }

  function isPromoUrl(raw) {
    if (raw == null) return false;
    return isBlockedHost(raw) || PROMO_RE.test(String(raw));
  }

  function shouldBlockAnchor(anchor) {
    const href = anchor.getAttribute('href') || anchor.href || '';
    if (isPromoUrl(href)) return true;
    if ((anchor.target || '').toLowerCase() !== '_blank') return false;
    const u = parseUrl(href);
    return Boolean(u && u.origin !== location.origin && !YOUTUBE_RE.test(u.hostname));
  }

  function queryAll(selector) {
    const roots = [document];
    const seen = new Set(roots);
    const hosts = document.querySelectorAll('[class*="player"], [id*="player"], [class*="video"], [id*="video"], media-player, video-js');
    for (const h of hosts) {
      if (h.shadowRoot && !seen.has(h.shadowRoot)) {
        seen.add(h.shadowRoot);
        roots.push(h.shadowRoot);
      }
    }
    const out = [];
    for (const root of roots) {
      try {
        out.push(...root.querySelectorAll(selector));
      } catch {}
    }
    return out;
  }

  function isVisible(el) {
    if (!el || el.nodeType !== 1 || el.closest('[data-si-hidden="1"]')) return false;
    if (!el.getClientRects().length) return false;
    const cs = getComputedStyle(el);
    return cs.display !== 'none' && cs.visibility !== 'hidden' && parseFloat(cs.opacity) >= 0.05;
  }

  function isPlayerContainer(el) {
    if (!el || el === document.body || el === document.documentElement) return true;
    if (el.id === '__next' || el.id === 'root' || el.tagName === 'MAIN') return true;
    return Boolean(el.querySelector && el.querySelector('video, iframe'));
  }

  function dispatchClick(el) {
    const opts = { bubbles: true, cancelable: true, view: window };
    try { el.dispatchEvent(new PointerEvent('pointerdown', opts)); } catch {}
    try { el.dispatchEvent(new MouseEvent('mousedown', opts)); } catch {}
    try { el.dispatchEvent(new PointerEvent('pointerup', opts)); } catch {}
    try { el.dispatchEvent(new MouseEvent('mouseup', opts)); } catch {}
    try { el.click(); } catch {}
  }

  function installPopupAndClickShield() {
    const fakeWin = {
      closed: false,
      focus() {},
      blur() {},
      close() {},
      postMessage() {},
      location: { href: '' },
      document: { write() {}, close() {} }
    };

    const origOpen = window.open;
    if (typeof origOpen === 'function') {
      window.open = function (url) {
        const str = url == null ? '' : String(url);
        const u = parseUrl(str);
        const isEmpty = !str || str === 'about:blank';
        const isCross = Boolean(u && u.origin !== location.origin && !YOUTUBE_RE.test(u.hostname));
        if (isEmpty || isPromoUrl(str) || isCross) return fakeWin;
        return origOpen.apply(this, arguments);
      };
    }

    document.addEventListener('click', (e) => {
      const a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
      if (!a || !shouldBlockAnchor(a)) return;
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
    }, true);

    const origAnchorClick = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      if (shouldBlockAnchor(this)) return;
      return origAnchorClick.apply(this, arguments);
    };
  }

  function installNetworkShield() {
    if (typeof window.fetch === 'function') {
      const origFetch = window.fetch;
      window.fetch = function (input) {
        const urlStr = typeof input === 'string' ? input : (input && input.url) || '';
        if (urlStr && isBlockedHost(urlStr)) {
          return Promise.resolve(new Response('', { status: 204 }));
        }
        return origFetch.apply(this, arguments);
      };
    }

    if (window.XMLHttpRequest) {
      const origOpen = XMLHttpRequest.prototype.open;
      const origSend = XMLHttpRequest.prototype.send;
      XMLHttpRequest.prototype.open = function (_method, url) {
        this.__siUrl = url == null ? '' : String(url);
        return origOpen.apply(this, arguments);
      };
      XMLHttpRequest.prototype.send = function () {
        if (this.__siUrl && isBlockedHost(this.__siUrl)) {
          try { this.abort(); } catch {}
          return;
        }
        return origSend.apply(this, arguments);
      };
    }
  }

  // Disembunyikan tanpa .remove() agar rekonsiliasi DOM React tidak rusak; inline !important
  // dipertahankan untuk override style inline dan elemen di dalam Shadow DOM.
  function hideInterstitialOverlays() {
    for (const a of queryAll('a[href]')) {
      if (a.closest('[data-si-hidden="1"]')) continue;
      const href = a.getAttribute('href') || a.href || '';
      if (!isPromoUrl(href)) continue;

      let target = a;
      let node = a;
      for (let i = 0; i < 6 && node && node !== document.body && node !== document.documentElement; i++) {
        if (isPlayerContainer(node)) break;
        const pos = getComputedStyle(node).position;
        if (pos === 'absolute' || pos === 'fixed') target = node;
        node = node.parentElement;
      }

      if (target.getAttribute('data-si-hidden') === '1' || isPlayerContainer(target)) continue;
      target.setAttribute('data-si-hidden', '1');
      target.style.setProperty('opacity', '0', 'important');
      target.style.setProperty('visibility', 'hidden', 'important');
      target.style.setProperty('pointer-events', 'none', 'important');
    }
  }

  function detectAdUI() {
    let hasBadge = false;
    let hasCountdown = false;
    let skipWait = false;
    let skipReadyBtn = null;

    for (const el of queryAll('button, [role="button"], a, span, div, p, h1, h2, h3, label')) {
      if (el.children.length > 2) continue;
      const raw = (el.textContent || '').replace(/\s+/g, ' ').trim();
      if (!raw || raw.length > 40 || SKIP_EXCLUDE_RE.test(raw)) continue;

      if (!hasBadge && AD_BADGE_RE.test(raw) && isVisible(el)) {
        hasBadge = true;
        continue;
      }
      if (!hasCountdown && AD_TIME_RE.test(raw) && isVisible(el)) {
        hasCountdown = true;
        continue;
      }
      if (!skipWait && SKIP_WAIT_RE.test(raw) && isVisible(el)) {
        skipWait = true;
        continue;
      }
      if (!skipReadyBtn) {
        const cleaned = raw.replace(/[›»→>×✕✖▸▶]+/g, '').replace(/\s+/g, ' ').trim();
        if (!SKIP_READY_RE.test(cleaned) || !isVisible(el)) continue;
        const ctrl = el.closest('button, [role="button"], a') || el;
        const interactive = ctrl.tagName === 'BUTTON' || ctrl.tagName === 'A' ||
          ctrl.getAttribute('role') === 'button' || getComputedStyle(ctrl).cursor === 'pointer';
        const disabled = ctrl.disabled === true || ctrl.getAttribute('aria-disabled') === 'true';
        if (interactive && !disabled) skipReadyBtn = ctrl;
      }
    }

    return {
      adUiActive: hasBadge || skipWait || Boolean(skipReadyBtn),
      strongVideoAdUi: skipWait || Boolean(skipReadyBtn) || (hasBadge && hasCountdown),
      skipReadyBtn
    };
  }

  function getVideoState(video) {
    let st = videoStates.get(video);
    if (!st) {
      st = {
        inAd: false,
        savedMuted: false,
        savedVolume: 1,
        savedRate: 1,
        seekAttempts: 0,
        seekBlocked: false,
        lastSeekTarget: 0,
        adSrc: ''
      };
      videoStates.set(video, st);
    }
    return st;
  }

  function restoreVideo(video, st) {
    if (!st.inAd) return;
    st.inAd = false;
    try {
      video.playbackRate = st.savedRate || 1;
      video.muted = st.savedMuted;
      video.volume = Number.isFinite(st.savedVolume) ? st.savedVolume : 1;
    } catch {}
    st.seekAttempts = 0;
    st.seekBlocked = false;
    st.adSrc = '';
  }

  function handleVideos(ui) {
    for (const video of queryAll('video')) {
      const st = getVideoState(video);
      const src = video.currentSrc || video.src || '';
      const dur = video.duration;
      const finiteDur = Number.isFinite(dur) && dur > 0;

      // Video >= 3 menit selalu dianggap episode utama agar audio dan kecepatan aman.
      if (finiteDur && dur >= MIN_EPISODE_SEC) {
        restoreVideo(video, st);
        continue;
      }

      const shortDur = finiteDur && dur <= MAX_AD_SEC;
      const adNow = Boolean(src && AD_VIDEO_SRC_RE.test(src)) ||
        (ui.strongVideoAdUi && (!finiteDur || shortDur));

      if (st.inAd && src && st.adSrc && src !== st.adSrc) {
        st.adSrc = src;
        st.seekAttempts = 0;
        st.seekBlocked = false;
        if (!adNow && !ui.adUiActive) {
          restoreVideo(video, st);
          continue;
        }
      }

      if (adNow) {
        if (!st.inAd) {
          st.inAd = true;
          st.savedMuted = video.muted;
          st.savedVolume = video.volume;
          st.savedRate = video.playbackRate > 1.5 ? 1 : (video.playbackRate || 1);
          st.seekAttempts = 0;
          st.seekBlocked = false;
          st.adSrc = src;
        }

        try {
          if (!video.muted) video.muted = true;
          if (video.volume > 0) video.volume = 0;
          if (video.paused && !video.ended) video.play().catch(() => {});
        } catch {}

        if (shortDur && dur > 1.5 && !st.seekBlocked) {
          if (st.seekAttempts > 0 && video.currentTime < st.lastSeekTarget - 2.5) {
            st.seekBlocked = true;
          } else if (st.seekAttempts < 2 && video.currentTime < dur - 0.6) {
            const target = Math.max(0, dur - 0.25);
            st.lastSeekTarget = target;
            st.seekAttempts += 1;
            try { video.currentTime = target; } catch { st.seekBlocked = true; }
          }
        }

        try {
          if (video.playbackRate !== AD_PLAYBACK_RATE) video.playbackRate = AD_PLAYBACK_RATE;
        } catch {}
      } else if (st.inAd && !ui.adUiActive && Date.now() - lastAdUiAt > 600) {
        restoreVideo(video, st);
      }
    }
  }

  function tick() {
    markIdlixRoot();
    hideInterstitialOverlays();
    const ui = detectAdUI();
    if (ui.adUiActive) lastAdUiAt = Date.now();

    if (ui.skipReadyBtn && Date.now() - lastSkipClickAt > 500) {
      lastSkipClickAt = Date.now();
      dispatchClick(ui.skipReadyBtn);
    }

    handleVideos(ui);
  }

  function start() {
    markIdlixRoot();
    tick();

    let queued = false;
    const obs = new MutationObserver(() => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        tick();
      });
    });

    if (document.documentElement) {
      obs.observe(document.documentElement, { childList: true, subtree: true });
    }
    setInterval(tick, POLL_MS);
  }

  markIdlixRoot();
  installPopupAndClickShield();
  installNetworkShield();

  if (document.documentElement) {
    start();
  } else {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  }
})();
