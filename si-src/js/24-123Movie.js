// ==UserScript==
// @name         StreamingIndo 123Movies Guard (JS)
// @namespace    https://local.streamingindo/
// @version      2.1.0
// @description  Runtime guard untuk 123Movies & player.html (pasangan adblock.css)
// @match        *://*.123movies.*/*
// @match        *://123movies.*/*
// @match        *://hd123movies.*/*
// @match        *://*/*
// @include      *
// @exclude      *://*.google.*/*
// @exclude      *://*.youtube.com/*
// @exclude      *://*.github.com/*
// @run-at       document-start
// @allFrames    true
// @grant        unsafeWindow
// ==/UserScript==

(function () {
  'use strict';

  const IS_STREAM_SITE =
    /(?:^|\.)(?:hd)?123movies\.|player\.html/i.test(location.href) ||
    (window.top !== window.self && /(?:^|\.)(?:hd)?123movies\./i.test(document.referrer || ''));

  if (!IS_STREAM_SITE && !document.querySelector('video')) {
    const host = location.hostname;
    if (!/123movies|cinesrc/i.test(host) && window.top === window.self) {
      return;
    }
  }

  const AD_HOSTS = [
    'reffpa.com',
    'congressonlineproject.org',
    'viieuvkf.com',
    'yellowishgather.com',
    'shopee.co.id',
    's.shopee.co.id',
    'doubleclick.net',
    'googlesyndication.com',
    'popads.net',
    'propellerads.com',
    'hilltopads',
    'adsterra'
  ];

  const isAdUrl = (url) => {
    if (!url) return false;
    const s = String(url).trim().toLowerCase();
    if (s === '' || s === 'about:blank' || s.startsWith('javascript:')) return false;
    return AD_HOSTS.some((h) => s.includes(h));
  };

  const win = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;

  const patchOpen = (targetWin) => {
    try {
      if (!targetWin || targetWin.__siOpenPatched) return;
      const orig = targetWin.open;
      targetWin.open = function (url, target, features) {
        if (!url || isAdUrl(url) || target === '_blank') {
          return null;
        }
        return orig ? orig.call(this, url, '_self', features) : null;
      };
      targetWin.__siOpenPatched = true;
    } catch (_) {}
  };

  patchOpen(window);
  patchOpen(win);
  try {
    patchOpen(window.top);
  } catch (_) {}

  const sanitizeNode = (el) => {
    if (!(el instanceof Element)) return;
    if (el.matches('a[href]')) {
      const href = el.getAttribute('href') || '';
      if (isAdUrl(href)) {
        el.dataset.siBlockedHref = href;
        el.removeAttribute('target');
        if (/watch movie/i.test(el.textContent || '') && location.pathname.includes('/movie/')) {
          const cleanBase = location.pathname.replace(/\/player\.html\/?$/i, '').replace(/\/+$/, '');
          el.setAttribute('href', `${cleanBase}/player.html`);
        } else {
          el.setAttribute('href', 'javascript:void(0)');
        }
      } else if (el.getAttribute('target') === '_blank') {
        el.removeAttribute('target');
        el.rel = 'noopener noreferrer';
      }
    }
    if (el.matches('iframe[src]')) {
      const src = el.getAttribute('src') || '';
      if (isAdUrl(src)) {
        el.remove();
      }
    }
  };

  const sweep = (root = document) => {
    try {
      root.querySelectorAll('a[href], iframe[src]').forEach(sanitizeNode);
    } catch (_) {}
  };

  const onPress = (e) => {
    const t = e.target instanceof Element ? e.target : null;
    if (!t) return;

    const a = t.closest('a[href]');
    if (a) {
      const rawHref = a.dataset.siBlockedHref || a.getAttribute('href') || '';
      if (isAdUrl(rawHref) || a.getAttribute('target') === '_blank') {
        e.preventDefault();
        e.stopPropagation();
        if (typeof e.stopImmediatePropagation === 'function') {
          e.stopImmediatePropagation();
        }
        a.removeAttribute('target');
        if (/watch movie/i.test(a.textContent || '') && location.pathname.includes('/movie/')) {
          const cleanBase = location.pathname.replace(/\/player\.html\/?$/i, '').replace(/\/+$/, '');
          location.assign(`${cleanBase}/player.html`);
        }
        return;
      }
    }

    const rect = t.getBoundingClientRect();
    const isFullOverlay =
      t.tagName === 'DIV' &&
      rect.width >= window.innerWidth * 0.75 &&
      rect.height >= window.innerHeight * 0.75 &&
      !t.querySelector('video, button, input, .controls') &&
      Number(getComputedStyle(t).opacity) < 0.35;

    if (isFullOverlay) {
      e.preventDefault();
      e.stopPropagation();
      t.remove();
    }
  };

  for (const ev of ['pointerdown', 'mousedown', 'touchstart', 'click', 'auxclick']) {
    document.addEventListener(ev, onPress, true);
  }

  let rafId = 0;
  const observer = new MutationObserver((mutations) => {
    if (rafId) return;
    rafId = requestAnimationFrame(() => {
      rafId = 0;
      for (const m of mutations) {
        for (const n of m.addedNodes) {
          if (n instanceof Element) {
            sanitizeNode(n);
            sweep(n);
          }
        }
      }
    });
  });

  const start = () => {
    sweep(document);
    if (document.documentElement) {
      observer.observe(document.documentElement, { childList: true, subtree: true });
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
})();
