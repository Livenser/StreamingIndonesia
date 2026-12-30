(() => {
  'use strict';

  const SI = window.SI;
  if (!SI || SI.__initLoaded) return;
  SI.__initLoaded = true;

  // Mulai intersepsi & MutationObserver sedini mungkin (document-start)
  SI.watchAds();

  function init() {
    if (SI.isChallengePage()) {
      document.documentElement.classList.add("si-ready");
      return;
    }

    // Iframe handling:
    // - si-frame (reset background hitam penuh) khusus target Netflix (Sokuja/Rebahin) & embed-nya
    // - anibiplay.net dilewati agar kontrol/embed bawaannya tidak terganggu
    if (window.self !== window.top) {
      const isAnibiFrame = SI.isAnibi();
      if (
        !isAnibiFrame &&
        (SI.isNetflixTarget() || SI.isTargetReferrer()) &&
        !SI.isAuthPage() &&
        !SI.isCommentOrCaptchaFrame() &&
        !document.querySelector("input[type='password'], textarea, select")
      ) {
        document.documentElement.classList.add("si-ready", "si-frame");
      }
      if (!isAnibiFrame) SI.cleanAds();
      return;
    }

    if (!document.body) {
      addEventListener("DOMContentLoaded", init, { once: true });
      return;
    }

    SI.markAuthElements();
    SI.cleanAds();

    if (!SI.isNetflixTarget()) {
      SI.syncFloats();
      addEventListener("popstate", SI.syncFloats);
      addEventListener("pageshow", SI.syncFloats);
      return;
    }

    if (SI.isAuthPage()) {
      document.documentElement.classList.add("si-ready");
      SI.syncFloats();
      return;
    }

    if (SI.isSokuja() && SI.siteModules.sokuja?.init) {
      SI.siteModules.sokuja.init();
      return;
    }

    if (SI.isRebahin() && SI.siteModules.rebahin?.init) {
      SI.siteModules.rebahin.init();
    }
  }

  if (document.readyState === "loading") {
    addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
