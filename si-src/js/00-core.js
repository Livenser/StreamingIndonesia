(() => {
  'use strict';

  const SI = (window.SI = window.SI || {});
  if (SI.__coreLoaded) return;
  SI.__coreLoaded = true;

  /* ------------------------------------------------------------------------
     1. Konfigurasi Target, Navigasi & Registry Situs
     ------------------------------------------------------------------------ */
  SI.WEB_UTAMA = { nama: "StreamingUtama", link: "https://z4.idlixku.com/" };
  SI.NAMA_DROPDOWN = "StreamingLain";
  SI.WEB_LAIN = [
    { nama: "IDLIXKU", link: "https://z4.idlixku.com/" },
    { nama: "CineHub", link: "https://cinehub.top/" },
    { nama: "CASAFLIX", link: "https://casaflix.my.id/" },
    { nama: "VeloFlix", link: "https://veloflix.my.id/" },
    { nama: "LK21 [MASIH BETA]", link: "https://tv14.lk21official.cc/" },
    { nama: "IMDB MOVIE", link: "https://hd123movies.club/" },
    { nama: "ANIMEINDO", link: "https://x7.sokuja.uk/" },
    { nama: "LYOIDINDO", link: "https://www.lloydnime.com/" },
    { nama: "ANIBIPLAY", link: "https://anibiplay.net/" },
  ];

  SI.SOKUJA_NAV = [
    { label: "Home", href: "/" },
    { label: "Anime List", href: "/anime/" },
    { label: "Genre", href: "/genre/" },
    { label: "Movies", href: "/anime/?type=movie&order=update" },
    { label: "Ongoing", href: "/anime/?status=ongoing&order=update" },
    { label: "Completed", href: "/anime/?status=completed&order=update" },
    { label: "Jadwal Rilis", href: "/jadwal-rilis-anime/" },
  ];

  const REBAHIN_HOST_RE = /(?:^|[.-])rebahin[a-z0-9]*\./i;
  const SOKUJA_HOST_RE = /(?:^|[.-])sokuja[a-z0-9]*\./i;
  const ANIBI_HOST_RE = /(?:^|[.-])anibiplay[a-z0-9]*\./i;

  const SITE_MATCHERS = [
    { key: "rebahin", re: REBAHIN_HOST_RE },
    { key: "sokuja", re: SOKUJA_HOST_RE },
    { key: "idlixku", re: /(?:^|[.-])idlix(?:ku)?[a-z0-9]*\./i },
    { key: "casaflix", re: /(?:^|[.-])casaflix[a-z0-9]*\./i },
    { key: "veloflix", re: /(?:^|[.-])veloflix[a-z0-9]*\./i },
    { key: "lk21", re: /(?:^|[.-])(?:lk21|layarkaca21)[a-z0-9]*\./i },
    { key: "lloydnime", re: /(?:^|[.-])lloydnime[a-z0-9]*\./i },
  ];

  SI.extraAdHosts = SI.extraAdHosts || [];
  SI.extraAdPaths = SI.extraAdPaths || [];
  SI.extraAntiAdblockRe = SI.extraAntiAdblockRe || [];
  SI.siteModules = SI.siteModules || {};

  SI.getSiteKey = (host = location.hostname) => {
    const h = String(host || "");
    const hit = SITE_MATCHERS.find((m) => m.re.test(h));
    return hit ? hit.key : "";
  };

  SI.isRebahinHost = (host) => REBAHIN_HOST_RE.test(String(host || ""));
  SI.isSokujaHost = (host) => SOKUJA_HOST_RE.test(String(host || ""));
  SI.isAnibiHost = (host) => ANIBI_HOST_RE.test(String(host || ""));
  SI.isRebahin = () => SI.isRebahinHost(location.hostname);
  SI.isSokuja = () => SI.isSokujaHost(location.hostname);
  SI.isAnibi = () => SI.isAnibiHost(location.hostname);
  SI.isNetflixTarget = () => SI.isSokuja();
  SI.isStrictHost = (host) => Boolean(SI.getSiteKey(host));
  SI.isStrictTarget = () => !SI.isAnibi() && (SI.isStrictHost(location.hostname) || SI.isStrictReferrer());

  SI.isTargetReferrer = function isTargetReferrer() {
    if (!document.referrer) return false;
    try {
      const refHost = new URL(document.referrer).hostname;
      return SI.isSokujaHost(refHost);
    } catch {
      return false;
    }
  };

  SI.isStrictReferrer = function isStrictReferrer() {
    if (!document.referrer) return false;
    try {
      const refHost = new URL(document.referrer).hostname;
      return SI.isStrictHost(refHost);
    } catch {
      return false;
    }
  };

  SI.registerSite = function registerSite(key, config = {}) {
    if (!key) return;
    if (Array.isArray(config.extraAdHosts)) SI.extraAdHosts.push(...config.extraAdHosts);
    if (Array.isArray(config.extraAdPaths)) SI.extraAdPaths.push(...config.extraAdPaths);
    if (Array.isArray(config.extraAntiAdblockRe)) SI.extraAntiAdblockRe.push(...config.extraAntiAdblockRe);
    SI.siteModules[key] = Object.assign(SI.siteModules[key] || {}, config);
  };

  SI.isChallengePage = function isChallengePage() {
    try {
      if (window._cf_chl_opt) return true;
      if (/^just a moment/i.test(document.title || "")) return true;
      return [...document.scripts].some((s) => s.textContent && s.textContent.includes("_cf_chl_opt"));
    } catch {
      return false;
    }
  };

  const initialKey = SI.getSiteKey(location.hostname);
  if (document.documentElement && !SI.isChallengePage()) {
    if (initialKey) {
      document.documentElement.classList.add("si-strict", "si-site-" + initialKey);
    } else if (!SI.isAnibi() && SI.isStrictReferrer()) {
      document.documentElement.classList.add("si-strict");
    }
    if (window.self === window.top && SI.isNetflixTarget()) {
      document.documentElement.classList.add("si-target");
      if (SI.isSokuja()) document.documentElement.classList.add("si-sokuja");
      if (SI.isRebahin()) document.documentElement.classList.add("si-rebahin");
    }
  }

  /* ------------------------------------------------------------------------
     2. Utilitas URL, Keamanan & Proteksi Login / Auth / Captcha
     ------------------------------------------------------------------------ */
  const AUTH_URL_RE = /(?:^|[/?#&_-])(login|signin|sign-in|log-in|auth|oauth|sso|register|signup|wp-login|account|checkout|payment)(?:$|[/?#&_-])/i;
  const AUTH_HOST_RE = /(?:^|\.)(?:accounts\.google\.com|auth0\.com|okta\.com|login\.microsoftonline\.com|appleid\.apple\.com|challenges\.cloudflare\.com|hcaptcha\.com|recaptcha\.net|stripe\.com|midtrans\.com|xendit\.co)$/i;
  const AUTH_PATH_HOST_RE = /(?:github\.com\/login|facebook\.com\/login|google\.com\/recaptcha)/i;
  const WHITELIST_HOST_RE = /(?:^|\.)(?:challenges\.cloudflare\.com|hcaptcha\.com|recaptcha\.net|accounts\.google\.com|auth0\.com|okta\.com|login\.microsoftonline\.com|appleid\.apple\.com|stripe\.com|midtrans\.com|xendit\.co|image\.tmdb\.org|themoviedb\.org|fonts\.googleapis\.com|fonts\.gstatic\.com|cdnjs\.cloudflare\.com|wp\.com|gravatar\.com)$/i;

  SI.AUTH_HOST_RE = AUTH_HOST_RE;

  SI.safeUrl = function safeUrl(raw, base = location.href) {
    if (!raw) return null;
    try {
      return new URL(String(raw), base);
    } catch {
      return null;
    }
  };

  SI.safeHref = function safeHref(raw, base = location.href) {
    const u = SI.safeUrl(raw, base);
    if (!u) return "";
    return u.protocol === "http:" || u.protocol === "https:" ? u.href : "";
  };

  SI.safeImgSrc = function safeImgSrc(raw, base = location.href) {
    if (!raw) return "";
    const str = String(raw).trim();
    if (/^data:image\/(?:png|jpe?g|webp|gif|avif);base64,/i.test(str)) return str;
    return SI.safeHref(str, base);
  };

  SI.rename = (text) => String(text || "").replace(/rebahin(?:xxi)?(?:21)?|sokuja/gi, "StreamingIndo");

  SI.hasPasswordForm = function hasPasswordForm(node) {
    return node instanceof Element && Boolean(node.matches('input[type="password"]') || node.querySelector('input[type="password"]'));
  };

  function isVisibleInput(node) {
    if (!(node instanceof Element)) return false;
    if (node.closest('[hidden], dialog:not([open]), details:not([open]), [aria-hidden="true"]')) return false;
    try {
      const st = getComputedStyle(node);
      if (st.display === "none" || st.visibility === "hidden" || Number(st.opacity) === 0) return false;
    } catch {}
    const r = node.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }

  SI.isAuthUrl = function isAuthUrl(raw) {
    if (!raw) return false;
    const u = SI.safeUrl(raw);
    if (!u) return AUTH_URL_RE.test(String(raw));
    return AUTH_HOST_RE.test(u.hostname) || AUTH_PATH_HOST_RE.test(u.hostname + u.pathname) || AUTH_URL_RE.test(u.pathname);
  };

  SI.isAuthPage = function isAuthPage() {
    if (!document.documentElement) return false;
    if (AUTH_HOST_RE.test(location.hostname) || AUTH_PATH_HOST_RE.test(location.hostname + location.pathname)) {
      return true;
    }
    if (AUTH_URL_RE.test(location.pathname)) {
      return true;
    }
    const pwInputs = document.querySelectorAll('input[type="password"], input[autocomplete*="current-password" i], input[autocomplete*="new-password" i]');
    return [...pwInputs].some(isVisibleInput);
  };

  SI.isAuthElement = function isAuthElement(node) {
    if (!(node instanceof Element)) return false;
    if (node.dataset && node.dataset.siAuth === "1") return true;
    if (node.closest('[data-si-auth="1"], [class*="turnstile" i], [class*="hcaptcha" i], [class*="recaptcha" i]')) return true;
    const link = node.matches("a[href]") ? node : node.closest("a[href]");
    if (link && SI.isAuthUrl(link.getAttribute("href"))) return true;
    const form = node.matches("form") ? node : node.closest("form");
    if (form && (SI.hasPasswordForm(form) || SI.isAuthUrl(form.getAttribute("action")))) return true;
    return false;
  };

  SI.markAuthElements = function markAuthElements(root = document) {
    if (!document.documentElement) return;
    const auth = SI.isAuthPage();
    document.documentElement.classList.toggle("si-auth-page", auth);
    if (!root || !root.querySelectorAll) return;
    root.querySelectorAll('input[type="password"], form, a[href]').forEach((elNode) => {
      const hostForm = elNode.matches("form") ? elNode : elNode.closest("form");
      const isLoginForm = hostForm && (SI.hasPasswordForm(hostForm) || SI.isAuthUrl(hostForm.getAttribute("action")));
      const isAuthLink = elNode.matches("a[href]") && SI.isAuthUrl(elNode.getAttribute("href"));
      if (isLoginForm || isAuthLink) {
        const target = hostForm || elNode;
        target.dataset.siAuth = "1";
        target.classList.remove("si-ad", "si-hidden");
      }
    });
  };

  SI.isCommentOrCaptchaFrame = function isCommentOrCaptchaFrame() {
    return Boolean(
      AUTH_HOST_RE.test(location.hostname) ||
      /(?:disqus|turnstile|hcaptcha|recaptcha)/i.test(location.hostname + location.pathname)
    );
  };

  /* ------------------------------------------------------------------------
     3. Mesin Adblock Multi-Lapis (Domain, Path, Popup, Request, Shadow DOM)
     ------------------------------------------------------------------------ */
  const AD_HOST_RE = /(?:^|\.)(?:doubleclick\.net|googlesyndication\.com|googleadservices\.com|googletagservices\.com|adservice\.google\.[a-z.]+|pagead2\.googlesyndication\.com|adsterra\.com|highperformanceformat\.com|highrevenueformat\.com|effectivegatecpm\.com|effectivecpm\.com|profitableratecpm\.com|propellerads\.com|propellerclick\.com|popads\.net|popcash\.net|exoclick\.com|exosrv\.com|realsrv\.com|magsrv\.com|pemsrv\.com|syndication\.exosrv\.com|juicyads\.com|hilltopads\.net|hilltopads\.com|monetag\.com|adskeeper\.co\.uk|adskeeper\.com|mgid\.com|taboola\.com|outbrain\.com|revcontent\.com|bidvertiser\.com|trafficjunky\.net|trafficstars\.com|ero-advertising\.com|plugrush\.com|adnxs\.com|criteo\.com|criteo\.net|pubmatic\.com|rubiconproject\.com|openx\.net|smartadserver\.com|zedo\.com|adform\.net|media\.net|amazon-adsystem\.com|an\.yandex\.ru|mc\.yandex\.ru|statcounter\.com|scorecardresearch\.com|quantserve\.com|bluekai\.com|krxd\.net|demdex\.net|moatads\.com|doubleverify\.com|adsafeprotected\.com|teads\.tv|yieldmo\.com|sharethrough\.com|triplelift\.com|sovrn\.com|gumgum\.com|indexww\.com|casalemedia\.com|33across\.com|zergnet\.com|nativo\.com|dianomi\.com|clickaine\.com|clickadu\.com|admaven\.com|ad-maven\.com|popmyads\.com|rollerads\.com|richads\.com|evadav\.com|galaksion\.com|kadam\.net|zeropark\.com|pushground\.com|megapush\.com|adcash\.com|yllix\.com|infolinks\.com|buysellads\.com|carbonads\.com|tsyndicate\.com|acscdn\.com|alwingulla\.com|dolohen\.com|nap5k\.com|otieu\.com|quge5\.com|go\.oclasrv\.com|onclickalgo\.com|onclickmax\.com|onclicksuper\.com|onclickprediction\.com|histats\.com|shinystat\.com|whos\.amung\.us|amung\.us|a-ads\.com|coinzilla\.com|stripchat\.com|chaturbate\.com|bongacams\.com|livejasmin\.com|1xbet\.com|mostbet\.com|melbet\.com|betwinner\.com|parimatch\.com)$/i;

  const AD_HOST_SUB_RE = /(?:^|\.)(?:[a-z0-9-]+\.)*(?:adsterra|propellerads|popunder|onclickads|popads|popcash|exoclick|juicyads|hilltopads|monetag|highperformanceformat|effectivegatecpm|effectivecpm|profitableratecpm|highrevenueformat|slotgacor|koko88|suroso88|ibosport|sbobet|bandartogel|judol)[a-z0-9-]*\.[a-z]{2,}/i;

  const AD_PATH_RE = /(?:^|\/)(?:pagead|popunder|popscript|pop(?:\.min)?\.js|adserver|ads_iframe|adsbygoogle|show_ads\.js|ads\.js|ad\.js|adunit|banner-iklan|iklan|vast(?:\.xml|\/|$)|vpaid|preroll|midroll)(?:$|[/?#&._-])/i;

  const JUDI_STRONG_RE = /\b(?:gacor|maxwin|rungkad|freespin|sbobet|togel|judol|judi\s*online|situs\s*slot|slot\s*online|slot\s*gacor|slot\s*deposit|slot\s*\d{2,4}|zeus\s*\d{2,4}|koko88|suroso88|ibosport|macau\d*|mahjong\s*ways|gates?\s*of\s*olympus|pragmatic\s*play|pg\s*soft|bonus\s*new\s*member|rtp\s*(?:live|slot)|anti\s*rungkad|scatter\s*hitam|wede\s*lancar|wd\s*cepat|depo\s*\d+|bandar\s*togel|casino\s*online|mix\s*parlay|link\s*alternatif|agen\s*(?:bola|togel|slot))\b/i;
  const JUDI_WEAK_RE = /\b(?:slot|depo|wd|scatter|jp|casino|zeus|mahjong|wede|parlay|judi|bet)\b/i;
  const JUDI_CONTEXT_RE = /\b(?:bonus|daftar|login|deposit|pulsa|qris|dana|ovo|gopay|link|vip|promo|rtp|apk|situs|win|jackpot|88|77|99|138|303|777|888|gacor|maxwin)\b/i;

  const REDIRECT_PARAMS = ["url", "u", "redirect", "redirect_url", "dest", "destination", "goto", "target", "out", "r", "link"];

  SI.isJudiText = function isJudiText(text) {
    const s = String(text || "");
    if (!s) return false;
    if (JUDI_STRONG_RE.test(s)) return true;
    return JUDI_WEAK_RE.test(s) && JUDI_CONTEXT_RE.test(s);
  };

  function matchesExtra(list, value) {
    return list.some((re) => re instanceof RegExp && re.test(value));
  }

  function isProtectedPlayerFrame(node) {
    if (!(node instanceof HTMLIFrameElement)) return false;
    if (node.allowFullscreen || node.hasAttribute("allowfullscreen")) return true;
    return Boolean(node.closest("#player, .player, .jwplayer, .plyr, .video-player, .embed-responsive, .si-watch-stage"));
  }

  SI.isAdUrl = function isAdUrl(raw) {
    if (!raw) return false;
    const str = String(raw).trim();
    if (/^(?:data:|blob:|about:|javascript:|chrome-extension:|moz-extension:)/i.test(str)) return false;
    const u = SI.safeUrl(str);
    if (!u) return JUDI_STRONG_RE.test(str);
    if (u.protocol !== "http:" && u.protocol !== "https:") return false;
    if (AUTH_HOST_RE.test(u.hostname) || AUTH_PATH_HOST_RE.test(u.hostname + u.pathname) || WHITELIST_HOST_RE.test(u.hostname)) return false;
    if (AD_HOST_RE.test(u.hostname) || AD_HOST_SUB_RE.test(u.hostname) || matchesExtra(SI.extraAdHosts, u.hostname)) return true;
    if (u.hostname !== location.hostname && SI.isJudiText(u.hostname)) return true;
    for (const p of REDIRECT_PARAMS) {
      const val = u.searchParams.get(p);
      if (!val) continue;
      const decoded = val.trim();
      const target = SI.safeUrl(decoded);
      if (target && !AUTH_HOST_RE.test(target.hostname) && !WHITELIST_HOST_RE.test(target.hostname)) {
        if (AD_HOST_RE.test(target.hostname) || AD_HOST_SUB_RE.test(target.hostname) || matchesExtra(SI.extraAdHosts, target.hostname) || JUDI_STRONG_RE.test(decoded)) {
          return true;
        }
      }
    }
    if (SI.isAuthUrl(u.href)) return false;
    if (AD_PATH_RE.test(u.pathname) || matchesExtra(SI.extraAdPaths, u.pathname + u.search)) return true;
    if (u.hostname !== location.hostname && SI.isJudiText(u.hostname + " " + u.pathname)) return true;
    return false;
  };

  function installGlobalStubs() {
    if (SI.isAuthPage() || SI.isChallengePage()) return;
    try {
      if (!window.adsbygoogle) {
        window.adsbygoogle = Object.assign([], { loaded: true, push() { return 0; } });
      }
    } catch {}
  }

  const origOpen = window.open;
  let allowPopupUntil = 0;

  function makeDummyWindow(url) {
    return {
      closed: false,
      opener: null,
      close() { this.closed = true; },
      focus() {},
      blur() {},
      postMessage() {},
      location: { href: url || "about:blank", assign() {}, replace() {} },
    };
  }

  const blockedOpen = function (...args) {
    const targetUrl = args[0] ? String(args[0]) : "";
    const targetIsKnownAdHost = (() => {
      const tu = SI.safeUrl(targetUrl);
      if (!tu) return false;
      return AD_HOST_RE.test(tu.hostname) || AD_HOST_SUB_RE.test(tu.hostname) || matchesExtra(SI.extraAdHosts, tu.hostname) || JUDI_STRONG_RE.test(tu.hostname);
    })();
    if (!targetIsKnownAdHost && (SI.isAuthPage() || SI.isAuthUrl(targetUrl))) {
      return origOpen.apply(this, args);
    }
    if (Date.now() < allowPopupUntil && targetUrl && !/^about:blank$/i.test(targetUrl) && !SI.isAdUrl(targetUrl) && !SI.isJudiText(targetUrl)) {
      allowPopupUntil = 0;
      return origOpen.apply(this, args);
    }
    return makeDummyWindow(targetUrl);
  };

  try {
    Object.defineProperty(window, "open", {
      configurable: true,
      enumerable: true,
      get() { return blockedOpen; },
      set() {},
    });
  } catch {
    window.open = blockedOpen;
  }

  const origClick = HTMLElement.prototype.click;
  HTMLElement.prototype.click = function (...args) {
    if (this && this.tagName === "A" && !SI.isAuthElement(this)) {
      const rawHref = this.getAttribute("href") || "";
      const u = SI.safeUrl(rawHref);
      const isOffSite = u && u.protocol.startsWith("http") && u.hostname !== location.hostname;
      if (SI.isAdUrl(rawHref) || SI.isJudiText(rawHref)) return;
      if (!this.isConnected && this.target === "_blank" && isOffSite && SI.isStrictTarget()) return;
    }
    return origClick.apply(this, args);
  };

  if (typeof window.fetch === "function") {
    const origFetch = window.fetch;
    window.fetch = function (input) {
      const rawUrl = typeof input === "string" ? input : (input && typeof input.url === "string" ? input.url : "");
      if (rawUrl && SI.isAdUrl(rawUrl)) {
        return Promise.resolve(new Response("", { status: 204, statusText: "Blocked" }));
      }
      return origFetch.apply(this, arguments);
    };
  }

  if (typeof XMLHttpRequest !== "undefined") {
    const origXhrOpen = XMLHttpRequest.prototype.open;
    const origXhrSend = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.open = function (method, url, ...rest) {
      this._siBlocked = Boolean(url && SI.isAdUrl(String(url)));
      if (this._siBlocked) return;
      return origXhrOpen.call(this, method, url, ...rest);
    };
    XMLHttpRequest.prototype.send = function (...args) {
      if (this._siBlocked) return;
      return origXhrSend.apply(this, args);
    };
  }

  if (navigator && typeof navigator.sendBeacon === "function") {
    const origBeacon = navigator.sendBeacon.bind(navigator);
    navigator.sendBeacon = function (url, data) {
      if (url && SI.isAdUrl(String(url))) return true;
      return origBeacon(url, data);
    };
  }

  function wrapSrcSetter(proto) {
    if (!proto) return;
    const desc = Object.getOwnPropertyDescriptor(proto, "src");
    if (!desc || !desc.set || !desc.configurable) return;
    Object.defineProperty(proto, "src", {
      configurable: true,
      enumerable: desc.enumerable,
      get() { return desc.get ? desc.get.call(this) : ""; },
      set(val) {
        if (val && !SI.isAuthElement(this) && !isProtectedPlayerFrame(this) && SI.isAdUrl(String(val))) {
          try { this.dataset.siBlocked = "1"; } catch {}
          if (this.tagName === "IFRAME") this.classList.add("si-ad");
          return;
        }
        return desc.set.call(this, val);
      },
    });
  }

  try {
    wrapSrcSetter(HTMLScriptElement.prototype);
    wrapSrcSetter(HTMLIFrameElement.prototype);
    const origSetAttr = Element.prototype.setAttribute;
    Element.prototype.setAttribute = function (name, value) {
      const lower = String(name || "").toLowerCase();
      if (
        lower === "src" &&
        (this.tagName === "SCRIPT" || this.tagName === "IFRAME") &&
        !SI.isAuthElement(this) &&
        !isProtectedPlayerFrame(this) &&
        SI.isAdUrl(String(value))
      ) {
        try { this.dataset.siBlocked = "1"; } catch {}
        if (this.tagName === "IFRAME") this.classList.add("si-ad");
        return;
      }
      return origSetAttr.call(this, name, value);
    };
  } catch {}

  if (typeof window.WebSocket === "function") {
    const OrigWS = window.WebSocket;
    const WrappedWS = function (url, protocols) {
      if (url && SI.isAdUrl(String(url))) {
        return {
          readyState: 3,
          url: String(url),
          close() {},
          send() {},
          addEventListener() {},
          removeEventListener() {},
          dispatchEvent() { return false; },
        };
      }
      return protocols !== undefined ? new OrigWS(url, protocols) : new OrigWS(url);
    };
    WrappedWS.prototype = OrigWS.prototype;
    ["CONNECTING", "OPEN", "CLOSING", "CLOSED"].forEach((k) => { WrappedWS[k] = OrigWS[k]; });
    try { window.WebSocket = WrappedWS; } catch {}
  }

  if (typeof window.EventSource === "function") {
    const OrigES = window.EventSource;
    const WrappedES = function (url, init) {
      if (url && SI.isAdUrl(String(url))) {
        return { readyState: 2, url: String(url), close() {}, addEventListener() {}, removeEventListener() {} };
      }
      return new OrigES(url, init);
    };
    WrappedES.prototype = OrigES.prototype;
    try { window.EventSource = WrappedES; } catch {}
  }

  if (SI.isStrictTarget()) {
    try {
      if (window.Notification && typeof window.Notification.requestPermission === "function") {
        window.Notification.requestPermission = (cb) => {
          if (typeof cb === "function") cb("denied");
          return Promise.resolve("denied");
        };
      }
    } catch {}
  }

  if (navigator && navigator.serviceWorker && typeof navigator.serviceWorker.register === "function") {
    const origSWRegister = navigator.serviceWorker.register.bind(navigator.serviceWorker);
    navigator.serviceWorker.register = function (scriptURL, options) {
      const raw = String(scriptURL || "");
      if (SI.isAdUrl(raw) || (SI.isStrictTarget() && !SI.isAuthPage())) {
        return Promise.resolve({
          scope: "",
          active: null,
          installing: null,
          waiting: null,
          unregister: () => Promise.resolve(true),
          update: () => Promise.resolve(),
          addEventListener() {},
          removeEventListener() {},
          pushManager: {
            subscribe: () => Promise.reject(new Error("Push ad blocked")),
            getSubscription: () => Promise.resolve(null),
          },
        });
      }
      return origSWRegister(scriptURL, options);
    };
  }

  function closeGlobalSwitcher(restoreFocus = false) {
    const swHost = document.getElementById("si-global-switcher");
    const sr = swHost && swHost.shadowRoot;
    if (!sr) return false;
    const details = sr.querySelector("details[open]");
    if (!details) return false;
    details.open = false;
    if (restoreFocus) {
      const summary = details.querySelector("summary");
      if (summary) summary.focus();
    }
    return true;
  }

  document.addEventListener("click", (e) => {
    const target = e.target instanceof Element ? e.target : null;
    if (!target) return;

    const path = typeof e.composedPath === "function" ? e.composedPath() : [];
    const swHost = document.getElementById("si-global-switcher");
    const backHost = document.getElementById("si-global-back");

    if (swHost && !path.includes(swHost)) {
      closeGlobalSwitcher(false);
    }
    if ((swHost && path.includes(swHost)) || (backHost && path.includes(backHost)) ||
        target.id === "si-global-switcher" || target.id === "si-global-back") {
      return;
    }

    if (e.isTrusted && SI.isAuthElement(target)) {
      allowPopupUntil = Date.now() + 5000;
    }

    const link = target.closest("a[href]");
    if (link && !SI.isAuthElement(link) && !link.closest("#si-nav, #si-home, #si-modal, .si-float")) {
      const rawHref = link.getAttribute("href") || "";
      if (SI.isAdUrl(rawHref)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        link.classList.add("si-ad");
        return;
      }
      const u = SI.safeUrl(rawHref);
      if (SI.isStrictTarget() && u && u.hostname !== location.hostname && link.target === "_blank") {
        const textSig = `${link.getAttribute("title") || ""} ${link.textContent || ""} ${link.querySelector("img")?.alt || ""}`;
        if (SI.isJudiText(rawHref + " " + textSig) || link.relList.contains("sponsored")) {
          e.preventDefault();
          e.stopImmediatePropagation();
          link.classList.add("si-ad");
          return;
        }
      }
    }

    if (SI.isNetflixTarget()) {
      const drop = target.closest(".si-drop");
      document.querySelectorAll(".si-drop.open").forEach((d) => {
        if (d !== drop) {
          d.classList.remove("open");
          const btn = d.querySelector("button");
          if (btn) btn.setAttribute("aria-expanded", "false");
        }
      });
    }
  }, true);

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;

    const swHost = document.getElementById("si-global-switcher");
    const sr = swHost && swHost.shadowRoot;
    if (sr && sr.querySelector("details[open]")) {
      const focusedInside = document.activeElement === swHost || sr.activeElement != null;
      closeGlobalSwitcher(focusedInside);
    }

    if (!SI.isNetflixTarget()) return;
    document.querySelectorAll(".si-drop.open").forEach((d) => {
      d.classList.remove("open");
      const btn = d.querySelector("button");
      if (btn) {
        btn.setAttribute("aria-expanded", "false");
        if (d.contains(document.activeElement)) btn.focus();
      }
    });
    if (document.documentElement.classList.contains("si-cinema")) {
      document.documentElement.classList.remove("si-cinema");
      const lampBtn = document.querySelector(".si-lamp");
      if (lampBtn) lampBtn.textContent = "Mode bioskop";
    }
  });

  function collectRoots(start = document) {
    const roots = [start];
    const queue = [start];
    const MAX_ROOTS = 80;
    while (queue.length && roots.length < MAX_ROOTS) {
      const current = queue.shift();
      if (!current || !current.querySelectorAll) continue;
      const nodes = current.querySelectorAll("*");
      for (let i = 0; i < nodes.length && roots.length < MAX_ROOTS; i++) {
        if (nodes[i].id === "si-global-switcher" || nodes[i].id === "si-global-back") continue;
        const sr = nodes[i].shadowRoot;
        if (sr && sr.mode === "open") {
          roots.push(sr);
          queue.push(sr);
        }
      }
    }
    return roots;
  }

  function removeMetaRefreshAds() {
    document.querySelectorAll('meta[http-equiv="refresh" i]').forEach((m) => {
      const content = m.getAttribute("content") || "";
      const match = content.match(/url\s*=\s*['"]?([^'">\s]+)/i);
      if (match && (SI.isAdUrl(match[1]) || SI.isJudiText(match[1]))) m.remove();
    });
  }

  SI.SAFE_PROTECT_SELECTOR = "#si-global-switcher, #si-global-back, .si-float, #si-nav, #si-home, #si-modal, #si-watch, .si-watch-stage, .si-chat-dock, .si-keep";

  function sweepAdsInRoot(root) {
    if (!root || !root.querySelectorAll) return;

    root.querySelectorAll('iframe[src], ins.adsbygoogle, [data-ad], [data-ad-slot], [data-ad-client], [data-ad-unit], [class*="sponsor" i], [id*="sponsor" i], [class*="iklan" i], [id*="iklan" i]').forEach((x) => {
      if (x.closest(SI.SAFE_PROTECT_SELECTOR) || SI.isAuthElement(x) || isProtectedPlayerFrame(x)) return;
      const raw = x.getAttribute("src") || "";
      const clsId = `${x.id || ""} ${typeof x.className === "string" ? x.className : ""}`;
      const isStrongAd = x.matches("ins.adsbygoogle, [data-ad], [data-ad-slot], [data-ad-client], [data-ad-unit]") ||
        /(?:^|[\s_-])(?:ads?|advert|sponsor|popunder|interstitial|sticky-ad|floating-ad|native-ad|iklan)(?:$|[\s_-])/i.test(clsId);
      if (isStrongAd || (raw && SI.isAdUrl(raw))) {
        x.classList.add("si-ad");
      }
    });

    root.querySelectorAll('a[href], img[src]').forEach((node) => {
      if (node.closest(SI.SAFE_PROTECT_SELECTOR) || SI.isAuthElement(node)) return;
      const isImg = node.tagName === "IMG";
      const anchor = isImg ? node.closest("a[href]") : node;
      const rawUrl = isImg ? (node.getAttribute("src") || "") : (node.getAttribute("href") || "");
      const textSig = `${node.getAttribute("alt") || ""} ${node.getAttribute("title") || ""} ${anchor ? (anchor.getAttribute("title") || "") : ""} ${!isImg ? (node.textContent || "") : ""}`.slice(0, 260);
      const inMovieCard = Boolean(node.closest(".ml-item, .movie-item, .item, .si-card, .si-hero"));

      let blocked = Boolean(rawUrl && SI.isAdUrl(rawUrl));
      if (!blocked && anchor) {
        const href = anchor.getAttribute("href") || "";
        const u = SI.safeUrl(href);
        const offSite = Boolean(u && u.protocol.startsWith("http") && u.hostname !== location.hostname);
        if (offSite && anchor.relList.contains("sponsored") && anchor.querySelector("img")) blocked = true;
        if (!blocked && offSite && SI.isJudiText(href + " " + textSig)) blocked = true;
        if (!blocked && SI.isStrictTarget() && offSite && anchor.target === "_blank" && isImg && !inMovieCard) blocked = true;
      }
      if (!blocked && isImg && SI.isStrictTarget() && !inMovieCard) {
        const isGif = /\.gif(?:[?#]|$)/i.test(rawUrl);
        if ((isGif && anchor && anchor.target === "_blank") || SI.isJudiText(textSig)) blocked = true;
      }
      if (blocked) {
        const target = anchor && anchor.parentElement && anchor.parentElement.childElementCount === 1 ? anchor : node;
        if (!target.closest(SI.SAFE_PROTECT_SELECTOR) && !SI.isAuthElement(target)) target.classList.add("si-ad");
      }
    });

    root.querySelectorAll('[style*="background-image" i]').forEach((elNode) => {
      if (elNode.closest(SI.SAFE_PROTECT_SELECTOR) || SI.isAuthElement(elNode)) return;
      const bgVal = elNode.style.backgroundImage || "";
      const match = bgVal.match(/url\(["']?(.*?)["']?\)/i);
      if (match && SI.isAdUrl(match[1])) elNode.classList.add("si-ad");
    });
  }

  function removeClickTraps(root) {
    if (!root || !root.querySelectorAll || SI.isAuthPage()) return;
    const modalSafe = '[role="dialog"], [aria-modal="true"], dialog, .modal, .swal2-container, [data-radix-portal], [class*="dropdown" i], [class*="popover" i]';

    root.querySelectorAll("div, ins, span, section, a").forEach((x) => {
      if (x.closest(SI.SAFE_PROTECT_SELECTOR) || x.closest(modalSafe) || SI.isAuthElement(x)) return;
      if (x.childElementCount > 1 || (x.textContent || "").trim()) return;
      const style = getComputedStyle(x);
      if (style.pointerEvents === "none") return;
      if (!/fixed|absolute/.test(style.position) || Number(style.zIndex) < 999) return;
      const r = x.getBoundingClientRect();
      const fullOverlay = r.width > innerWidth * 0.6 && r.height > innerHeight * 0.6;
      const transparentTrap = Number(style.opacity) < 0.15 || /transparent|rgba\(0,\s*0,\s*0,\s*0\)/i.test(style.backgroundColor);
      const isAdAnchor = x.tagName === "A" && SI.isAdUrl(x.getAttribute("href"));
      if (fullOverlay && (transparentTrap || isAdAnchor || ((SI.isNetflixTarget() || SI.isRebahin()) && Number(style.zIndex) >= 9999))) {
        x.classList.add("si-ad");
      }
    });

    if (SI.isStrictTarget()) {
      document.querySelectorAll("iframe.si-player, video.si-player, iframe[allowfullscreen], video").forEach((player) => {
        const pr = player.getBoundingClientRect();
        if (pr.width < 200 || pr.height < 120) return;
        document.querySelectorAll("a[href], div[onclick]").forEach((ov) => {
          if (ov === player || ov.contains(player) || ov.closest(SI.SAFE_PROTECT_SELECTOR) || SI.isAuthElement(ov)) return;
          if ((ov.textContent || "").trim()) return;
          const st = getComputedStyle(ov);
          if (st.pointerEvents === "none" || !/fixed|absolute/.test(st.position)) return;
          const or = ov.getBoundingClientRect();
          const overlapW = Math.max(0, Math.min(pr.right, or.right) - Math.max(pr.left, or.left));
          const overlapH = Math.max(0, Math.min(pr.bottom, or.bottom) - Math.max(pr.top, or.top));
          if (overlapW * overlapH > pr.width * pr.height * 0.6) {
            ov.classList.add("si-ad");
          }
        });
      });
    }
  }

  function skipAds(root) {
    if (!root || !root.querySelectorAll) return;
    const specificSkip = root.querySelectorAll(".ytp-skip-ad-button, .ytp-ad-skip-button, .ytp-ad-skip-button-modern, .vjs-skip-ad, .jw-skip, .ima-ad-skip-button");
    specificSkip.forEach((btn) => {
      if (!SI.isAuthElement(btn) && btn.getClientRects().length) {
        try { btn.click(); } catch {}
      }
    });
    root.querySelectorAll('button, [role="button"]').forEach((btn) => {
      if (SI.isAuthElement(btn) || btn.closest(SI.SAFE_PROTECT_SELECTOR)) return;
      const txt = (btn.textContent || "").trim();
      if (/^(skip ads?|skip iklan|lewati( iklan)?)\W*$/i.test(txt) && btn.getClientRects().length) {
        try { btn.click(); } catch {}
      }
    });
  }

  let videoAdTimer = 0;
  function cleanVideoAds() {
    const adPlayer = document.querySelector(".ad-showing, .ad-interrupting");
    document.querySelectorAll("video").forEach((v) => {
      const inAd = Boolean(v.closest(".ad-showing, .ad-interrupting"));
      if (inAd) {
        if (!v.dataset.siWasAd) {
          v.dataset.siWasAd = "1";
          v.dataset.siPrevMuted = String(Boolean(v.muted));
        }
        v.muted = true;
        if (Number.isFinite(v.duration) && v.duration > 0 && v.duration < 600 && v.currentTime < v.duration - 0.1) {
          try { v.currentTime = v.duration; } catch {}
        }
      } else if (v.dataset.siWasAd === "1") {
        v.muted = v.dataset.siPrevMuted === "true";
        delete v.dataset.siWasAd;
        delete v.dataset.siPrevMuted;
      }
    });
    if (adPlayer && !videoAdTimer) {
      videoAdTimer = setInterval(() => {
        skipAds(document);
        cleanVideoAds();
      }, 1000);
    } else if (!adPlayer && videoAdTimer) {
      clearInterval(videoAdTimer);
      videoAdTimer = 0;
    }
  }

  const BASE_ANTI_ADBLOCK_RE = /(?:disable|turn off|pause)\s+(?:your\s+)?ad\s*block|matikan\s+ad\s*block|nonaktifkan\s+ad\s*block|adblock\s+detected/i;

  function cleanAntiAdblock() {
    if (!SI.isStrictTarget() || SI.isAuthPage() || SI.isChallengePage() || !document.body) return;
    document.querySelectorAll("div, section, aside").forEach((node) => {
      if (node.closest(SI.SAFE_PROTECT_SELECTOR) || SI.isAuthElement(node) || SI.hasPasswordForm(node)) return;
      const st = getComputedStyle(node);
      if (st.position !== "fixed" || Number(st.zIndex) < 900) return;
      const txt = (node.textContent || "").replace(/\s+/g, " ").trim();
      const matched = BASE_ANTI_ADBLOCK_RE.test(txt) || matchesExtra(SI.extraAntiAdblockRe, txt);
      if (txt.length > 10 && txt.length <= 500 && matched) {
        node.classList.add("si-ad");
        if (getComputedStyle(document.body).overflow === "hidden") document.body.style.overflow = "";
        if (getComputedStyle(document.documentElement).overflow === "hidden") document.documentElement.style.overflow = "";
      }
    });
  }

  SI.cleanAds = function cleanAds() {
    SI.syncFloats();
    SI.markAuthElements();
    if (SI.isAuthPage() || SI.isChallengePage() || !document.body) return;
    removeMetaRefreshAds();
    const roots = collectRoots(document);
    roots.forEach((r) => {
      sweepAdsInRoot(r);
      removeClickTraps(r);
      skipAds(r);
    });
    cleanVideoAds();
    cleanAntiAdblock();
    const key = SI.getSiteKey(location.hostname);
    const mod = key && SI.siteModules[key];
    if (mod && typeof mod.clean === "function") {
      try { mod.clean(document); } catch {}
    }
  };

  let adsWatching = false;
  let adsThrottleTimer = 0;
  SI.watchAds = function watchAds() {
    if (adsWatching) return;
    adsWatching = true;
    installGlobalStubs();
    SI.cleanAds();
    const run = () => {
      if (adsThrottleTimer) return;
      adsThrottleTimer = setTimeout(() => {
        adsThrottleTimer = 0;
        SI.cleanAds();
      }, 350);
    };
    const target = document.documentElement || document.body;
    if (target) {
      new MutationObserver(run).observe(target, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["style", "class", "src", "href"],
      });
    }
    addEventListener("pageshow", run, { passive: true });
  };

  /* ------------------------------------------------------------------------
     4. Utilitas UI Bersama & Switcher Website Global (Shadow DOM)
     ------------------------------------------------------------------------ */
  SI.el = function el(tag, props = {}, ...kids) {
    const node = document.createElement(tag);
    Object.entries(props).forEach(([key, val]) => {
      if (val === undefined || val === null) return;
      if (key === "attrs" && typeof val === "object") {
        Object.entries(val).forEach(([ak, av]) => node.setAttribute(ak, String(av)));
      } else if (key.startsWith("aria") && key !== "ariaLabel" && typeof val === "string") {
        const dash = key.replace(/[A-Z]/g, (m) => "-" + m.toLowerCase());
        node.setAttribute(dash, val);
      } else {
        node[key] = val;
      }
    });
    node.append(...kids);
    return node;
  };

  SI.bgCss = (url) => (url ? `url(${JSON.stringify(url)})` : "none");

  SI.getValidWebLain = function getValidWebLain() {
    return SI.WEB_LAIN
      .map((w) => ({ nama: String(w.nama || "").trim(), href: SI.safeHref(w.link) }))
      .filter((w) => w.nama && w.href);
  };

  function isCurrentSite(rawHref) {
    const u = SI.safeUrl(rawHref);
    if (!u) return false;
    const norm = (h) => h.toLowerCase().replace(/^www\./, "");
    return norm(u.hostname) === norm(location.hostname);
  }

  function createSvgChevron() {
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 16 16");
    svg.setAttribute("width", "14");
    svg.setAttribute("height", "14");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("class", "si-sw-chevron");
    const path = document.createElementNS(NS, "path");
    path.setAttribute("d", "M4 10l4-4 4 4");
    svg.appendChild(path);
    return svg;
  }

  function applyHostResetStyles(host, isBack = false) {
    host.className = isBack ? "si-float si-back" : "si-float";
    const props = [
      ["position", "fixed"],
      ["bottom", "16px"],
      ["bottom", "calc(16px + env(safe-area-inset-bottom, 0px))"],
      [isBack ? "left" : "right", "16px"],
      [isBack ? "left" : "right", isBack ? "calc(16px + env(safe-area-inset-left, 0px))" : "calc(16px + env(safe-area-inset-right, 0px))"],
      [isBack ? "right" : "left", "auto"],
      ["top", "auto"],
      ["z-index", "2147483647"],
      ["display", "block"],
      ["margin", "0"],
      ["padding", "0"],
      ["border", "0"],
      ["background", "transparent"],
      ["min-width", "0"],
      ["min-height", "0"],
      ["width", "auto"],
      ["height", "auto"],
      ["max-width", "none"],
      ["max-height", "none"],
      ["box-shadow", "none"],
      ["overflow", "visible"],
      ["float", "none"],
      ["transform", "none"],
      ["visibility", "visible"],
      ["opacity", "1"],
      ["pointer-events", "auto"],
    ];
    props.forEach(([k, v]) => host.style.setProperty(k, v, "important"));
  }

  const SWITCHER_SHADOW_CSS = `
    :host {
      all: initial;
      color-scheme: dark;
      font-family: system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      font-size: 14px;
      line-height: 1.4;
      color: #FFFFFF;
    }
    *, *::before, *::after {
      box-sizing: border-box;
    }
    .si-sw {
      position: relative;
      display: inline-block;
    }
    .si-sw-trigger {
      list-style: none;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      min-height: 44px;
      min-width: 120px;
      padding: 0 14px;
      border-radius: 6px;
      border: 1px solid rgba(255, 255, 255, 0.24);
      background: #1F1F1F;
      color: #FFFFFF;
      font-size: 13px;
      font-weight: 600;
      letter-spacing: 0.01em;
      cursor: pointer;
      user-select: none;
      box-shadow: 0 6px 20px rgba(0, 0, 0, 0.5);
      transition: background 0.16s ease, border-color 0.16s ease;
    }
    .si-sw-trigger::-webkit-details-marker { display: none; }
    .si-sw-trigger::marker { content: ""; }
    .si-sw-trigger:hover { background: #2D2D2D; border-color: rgba(255, 255, 255, 0.4); }
    .si-sw-trigger:active { background: #141414; }
    .si-sw-trigger:focus-visible, .si-sw-link:focus-visible { outline: 2px solid #FFFFFF; outline-offset: 2px; }
    .si-sw-chevron { flex-shrink: 0; transition: transform 0.18s ease; }
    .si-sw[open] .si-sw-chevron { transform: rotate(180deg); }
    .si-sw-panel {
      position: absolute;
      right: 0;
      bottom: calc(100% + 8px);
      display: grid;
      gap: 2px;
      min-width: 210px;
      max-width: calc(100vw - 32px);
      max-height: min(60vh, 340px);
      overflow-y: auto;
      padding: 6px;
      border-radius: 8px;
      border: 1px solid rgba(255, 255, 255, 0.2);
      background: #1F1F1F;
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.72);
    }
    .si-sw-link {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      min-height: 44px;
      padding: 0 12px;
      border-radius: 5px;
      border-left: 3px solid transparent;
      color: #F2F2F2;
      font-size: 13px;
      font-weight: 500;
      text-decoration: none;
      white-space: nowrap;
      cursor: pointer;
      transition: background 0.15s ease, color 0.15s ease;
    }
    .si-sw-link:hover { background: #2D2D2D; color: #FFFFFF; }
    .si-sw-link:active { background: #383838; }
    .si-sw-link[aria-current="page"] {
      background: #262626;
      border-left-color: #E50914;
      color: #FFFFFF;
      font-weight: 700;
    }
    .si-sw-badge {
      font-size: 11px;
      font-weight: 600;
      padding: 2px 6px;
      border-radius: 3px;
      background: #831010;
      color: #FFFFFF;
    }
    @media (max-width: 480px) {
      .si-sw-trigger { min-width: 44px; padding: 0 12px; }
      .si-sw-panel { min-width: min(220px, calc(100vw - 32px)); }
    }
    @media (prefers-reduced-motion: reduce) {
      .si-sw-trigger, .si-sw-chevron, .si-sw-link { transition: none; }
    }
  `;

  function createGlobalSwitcherHost() {
    const items = SI.getValidWebLain();
    if (!items.length) return null;

    const host = document.createElement("div");
    host.id = "si-global-switcher";
    applyHostResetStyles(host, false);

    const shadow = host.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = SWITCHER_SHADOW_CSS;

    const summary = SI.el(
      "summary",
      { className: "si-sw-trigger", attrs: { "aria-label": SI.NAMA_DROPDOWN } },
      SI.el("span", { textContent: SI.NAMA_DROPDOWN }),
      createSvgChevron()
    );

    const panel = SI.el("div", { className: "si-sw-panel", attrs: { role: "navigation", "aria-label": SI.NAMA_DROPDOWN } });
    items.forEach((w) => {
      const current = isCurrentSite(w.href);
      const a = SI.el(
        "a",
        {
          className: "si-sw-link",
          href: w.href,
          attrs: current ? { "aria-current": "page" } : {},
        },
        SI.el("span", { textContent: w.nama }),
        current ? SI.el("span", { className: "si-sw-badge", textContent: "Aktif" }) : ""
      );
      panel.append(a);
    });

    const details = SI.el("details", { className: "si-sw" }, summary, panel);
    shadow.append(style, details);
    return host;
  }

  function createGlobalBackHost(backHref) {
    const host = document.createElement("div");
    host.id = "si-global-back";
    applyHostResetStyles(host, true);

    const shadow = host.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = SWITCHER_SHADOW_CSS + `
      .si-sw-back {
        display: inline-flex;
        align-items: center;
        min-height: 44px;
        padding: 0 14px;
        border-radius: 6px;
        border: 1px solid rgba(255, 255, 255, 0.24);
        background: #1F1F1F;
        color: #FFFFFF;
        font-size: 13px;
        font-weight: 600;
        text-decoration: none;
        cursor: pointer;
        box-shadow: 0 6px 20px rgba(0, 0, 0, 0.5);
        transition: background 0.16s ease;
      }
      .si-sw-back:hover { background: #2D2D2D; }
      .si-sw-back:focus-visible { outline: 2px solid #FFFFFF; outline-offset: 2px; }
    `;

    const link = SI.el("a", {
      className: "si-sw-back",
      href: backHref,
      textContent: "← " + (SI.WEB_UTAMA.nama || "Website Utama"),
    });
    shadow.append(style, link);
    return host;
  }

  SI.syncFloats = function syncFloats() {
    if (!document.body || window.self !== window.top || SI.isChallengePage()) return;
    if (SI.isNetflixTarget() && !document.documentElement.classList.contains("si-ready")) return;

    const hasNavDrop = SI.isNetflixTarget() && Boolean(document.querySelector("#si-nav .si-drop"));
    const existingSwitcher = document.getElementById("si-global-switcher");

    if (hasNavDrop && existingSwitcher) {
      existingSwitcher.remove();
    } else if (!hasNavDrop && !existingSwitcher) {
      const host = createGlobalSwitcherHost();
      if (host) document.body.append(host);
    }

    const backHref = SI.safeHref(SI.WEB_UTAMA.link);
    const existingBack = document.getElementById("si-global-back");
    if (backHref && !isCurrentSite(backHref)) {
      if (!existingBack) {
        document.body.append(createGlobalBackHost(backHref));
      }
    } else if (existingBack) {
      existingBack.remove();
    }
  };

  SI.isRealPlayerCandidate = function isRealPlayerCandidate(node) {
    if (!node || node.classList.contains("si-ad") || node.closest("#si-nav, #si-home, #si-modal, .si-chat-dock, [data-si-auth='1']")) return false;
    const raw = node.getAttribute("src") || "";
    if (raw && !isProtectedPlayerFrame(node) && SI.isAdUrl(raw)) return false;
    const r = node.getBoundingClientRect();
    const minW = Math.min(480, Math.max(240, innerWidth * 0.72));
    return (r.width >= minW && r.height >= 180) || (node.tagName === "VIDEO" && r.width >= 200 && r.height >= 120);
  };

  SI.hideInfoBoxes = function hideInfoBoxes(root = document.body) {
    if (!root || SI.isAuthPage()) return;
    root.querySelectorAll("div, section, aside, p").forEach((node) => {
      if (node.closest(SI.SAFE_PROTECT_SELECTOR) || SI.isAuthElement(node)) return;
      if (node.querySelector("main, #main-content, select, form, iframe, video, textarea")) return;
      const txt = (node.textContent || "").replace(/\s+/g, " ").trim();
      if (txt.length > 0 && txt.length <= 220 && /info baru|fitur baru/i.test(txt)) {
        node.classList.add("si-ad");
      }
    });
  };

  SI.hideWatchClutter = function hideWatchClutter(root = document.body) {
    if (!document.documentElement.classList.contains("si-watch-page") || !root || SI.isAuthPage()) return;
    const patterns = /\b(bagikan|rating penonton|tips streaming lancar|cara download|panduan komentar|pilih stiker|alamat domain website permanen)\b/i;
    root.querySelectorAll("div, section, p, span, a, button").forEach((node) => {
      if (node.closest(SI.SAFE_PROTECT_SELECTOR) || node.closest("#comments, .comments-area, #disqus_thread, [class*='server' i], [class*='episode' i]") || SI.isAuthElement(node)) return;
      if (node.querySelector("iframe, video, main, form, textarea")) return;
      const txt = (node.textContent || "").replace(/\s+/g, " ").trim();
      if (txt.length > 0 && txt.length <= 220 && patterns.test(txt)) {
        const target = node.closest(".share, .rating") || node;
        if (target && !target.querySelector("iframe, video, textarea, .si-keep")) {
          target.classList.add("si-watch-noise");
        }
      }
    });
  };

  let scrubbedKey = "";
  SI.resetScrubKey = () => { scrubbedKey = ""; };
  SI.scrubBranding = function scrubBranding(root = document.body) {
    if (!SI.isNetflixTarget() || !root) return;
    const key = `${location.href}|${root.childElementCount}`;
    if (scrubbedKey === key) return;
    scrubbedKey = key;
    document.title = SI.rename(document.title);
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const p = node.parentElement;
      if (!p || p.closest("script, style, noscript, code, pre, input, textarea, [contenteditable='true'], [data-si-auth='1']")) continue;
      if (/sokuja|rebahin/i.test(node.nodeValue || "")) {
        node.nodeValue = SI.rename(node.nodeValue);
      }
    }
  };

  SI.buildPauseButton = function buildPauseButton(paused, onToggle) {
    const btn = SI.el("button", {
      type: "button",
      className: "si-btn alt si-hero-pause",
      textContent: paused ? "Lanjut" : "Jeda",
      attrs: {
        "aria-label": paused ? "Lanjutkan rotasi unggulan" : "Jeda rotasi unggulan",
        "aria-pressed": String(paused),
      },
      onclick: () => {
        const next = onToggle();
        btn.textContent = next ? "Lanjut" : "Jeda";
        btn.setAttribute("aria-label", next ? "Lanjutkan rotasi unggulan" : "Jeda rotasi unggulan");
        btn.setAttribute("aria-pressed", String(next));
      },
    });
    return btn;
  };
})();
