(() => {
  'use strict';

  const SI = window.SI;
  if (!SI || SI.__sokujaLoaded || !SI.isSokuja()) return;
  SI.__sokujaLoaded = true;

  const { el, safeHref, safeImgSrc, rename } = SI;

  let dragState = { track: null, moved: false, startX: 0, startScroll: 0 };
  let dragListenersInstalled = false;

  function ensureDragListeners() {
    if (dragListenersInstalled) return;
    dragListenersInstalled = true;
    window.addEventListener("pointermove", (e) => {
      if (!dragState.track) return;
      const dx = e.clientX - dragState.startX;
      if (Math.abs(dx) > 6) dragState.moved = true;
      dragState.track.scrollLeft = dragState.startScroll - dx;
    }, { passive: true });
    window.addEventListener("pointerup", () => {
      if (!dragState.track) return;
      const tr = dragState.track;
      const wasMoved = dragState.moved;
      dragState.track = null;
      tr.classList.remove("is-dragging");
      if (wasMoved) {
        const suppress = (ev) => { ev.preventDefault(); ev.stopPropagation(); };
        tr.addEventListener("click", suppress, { capture: true, once: true });
        setTimeout(() => tr.removeEventListener("click", suppress, { capture: true }), 80);
      }
    });
  }

  function bindSokujaDragScroll(track) {
    if (track.dataset.siDrag === "1") return;
    track.dataset.siDrag = "1";
    ensureDragListeners();
    track.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || e.target.closest("a")) return;
      dragState.track = track;
      dragState.moved = false;
      dragState.startX = e.clientX;
      dragState.startScroll = track.scrollLeft;
      track.classList.add("is-dragging");
    });
  }

  function bindSokujaArrows(track, leftBtn, rightBtn) {
    const sync = () => {
      const max = Math.max(0, track.scrollWidth - track.clientWidth);
      leftBtn.classList.toggle("is-disabled", max <= 8 || track.scrollLeft <= 4);
      rightBtn.classList.toggle("is-disabled", max <= 8 || track.scrollLeft >= max - 4);
    };
    leftBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      track.scrollBy({ left: -Math.max(380, track.clientWidth * 0.85), behavior: "smooth" });
    });
    rightBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      track.scrollBy({ left: Math.max(380, track.clientWidth * 0.85), behavior: "smooth" });
    });
    track.addEventListener("scroll", sync, { passive: true });
    if (typeof ResizeObserver === "function") {
      new ResizeObserver(sync).observe(track);
    } else {
      addEventListener("resize", sync, { passive: true });
    }
    bindSokujaDragScroll(track);
    requestAnimationFrame(sync);
  }

  function readSokujaCard(card) {
    const link = card.matches("a[href]") ? card : card.querySelector("a[href]");
    const img = card.querySelector("img");
    if (!link || !img) return null;
    const href = safeHref(link.href);
    const title = link.title || card.querySelector("h2, h3")?.textContent || img.alt || link.textContent.trim().slice(0, 80);
    const src = safeImgSrc(img.dataset.original || img.dataset.src || img.dataset.lazySrc || img.currentSrc || img.src);
    if (!href || !src || !title?.trim()) return null;
    return { href, title: rename(title.trim()), src };
  }

  function findSokujaCards(doc) {
    const known = [...doc.querySelectorAll(".ml-item, .movie-item, .item")];
    if (known.some(readSokujaCard)) return known;
    const groups = new Map();
    doc.querySelectorAll("a[href] img").forEach((img) => {
      if (img.closest("#si-nav, #si-home, #si-modal, header, nav, footer")) return;
      const card = img.closest("a[href]");
      const parent = card?.parentElement;
      if (!parent || parent === doc.body) return;
      if (!groups.has(parent)) groups.set(parent, new Set());
      groups.get(parent).add(card);
    });
    return [...groups.values()].filter((set) => set.size >= 4).flatMap((set) => [...set]);
  }

  function openSokujaModal(film) {
    const modal = document.getElementById("si-modal");
    if (!modal) return;
    const art = el("img", { className: "si-modal-art", src: film.src, alt: film.title });
    const close = el("button", {
      type: "button",
      className: "si-close",
      textContent: "×",
      attrs: { "aria-label": "Tutup" },
      onclick: () => modal.close(),
    });
    modal.replaceChildren(
      close,
      art,
      el("div", { className: "si-modal-body" },
        el("h2", { textContent: film.title }),
        el("a", { className: "si-btn", href: film.href, textContent: "Putar" })
      )
    );
    if (!modal.open && typeof modal.showModal === "function") modal.showModal();
  }

  function buildSokujaRow(name, films, landscape = false) {
    const track = el("div", { className: "si-track" });
    films.forEach((film, i) => {
      const img = el("img", { src: film.src, alt: film.title, loading: "lazy", decoding: "async" });
      const btn = el("button", {
        type: "button",
        className: landscape ? "si-card landscape" : "si-card",
        attrs: { "aria-label": film.title },
        onclick: () => openSokujaModal(film),
      }, img, el("span", { textContent: film.title }));
      btn.style.setProperty("--si-i", String(i));
      track.append(btn);
    });
    const leftBtn = el("button", { type: "button", className: "si-arrow left", textContent: "‹", attrs: { "aria-label": "Geser ke kiri" } });
    const rightBtn = el("button", { type: "button", className: "si-arrow right", textContent: "›", attrs: { "aria-label": "Geser ke kanan" } });
    const wrap = el("section", { className: "si-row-wrap" },
      el("div", { className: "si-row-head" }, el("h2", { textContent: name })),
      leftBtn,
      track,
      rightBtn
    );
    bindSokujaArrows(track, leftBtn, rightBtn);
    return wrap;
  }

  function buildSokujaNav() {
    if (document.getElementById("si-nav")) return;
    const links = el("div", { className: "si-links" });
    const currentUrl = new URL(location.href);

    SI.SOKUJA_NAV.forEach((item) => {
      const target = new URL(item.href, location.origin);
      const a = el("a", { href: target.href, textContent: item.label });
      const tStatus = target.searchParams.get("status") || "";
      const cStatus = currentUrl.searchParams.get("status") || "";
      const tType = target.searchParams.get("type") || "";
      const cType = currentUrl.searchParams.get("type") || "";
      const isMatch = target.pathname === currentUrl.pathname && tStatus === cStatus && tType === cType;
      if (isMatch) a.setAttribute("aria-current", "page");
      links.append(a);
    });

    const searchInput = el("input", {
      type: "search",
      name: "s",
      placeholder: "Cari judul...",
      attrs: { "aria-label": "Cari judul" },
    });
    const searchForm = el("form", {
      role: "search",
      onsubmit: (e) => {
        e.preventDefault();
        const q = searchInput.value.trim();
        location.href = q ? `${location.origin}/?s=${encodeURIComponent(q)}` : `${location.origin}/`;
      },
    }, searchInput);

    const others = SI.getValidWebLain().map((w) => el("a", { href: w.href, textContent: w.nama }));
    const dropBtn = el("button", {
      type: "button",
      textContent: SI.NAMA_DROPDOWN,
      attrs: { "aria-expanded": "false", "aria-haspopup": "true" },
    });
    const drop = el("div", { className: "si-drop" }, dropBtn, el("div", { className: "si-menu" }, ...others));
    dropBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const open = drop.classList.toggle("open");
      dropBtn.setAttribute("aria-expanded", String(open));
    });

    const nav = el("nav", { id: "si-nav", attrs: { "aria-label": "Navigasi utama" } },
      el("a", { className: "si-brand", href: "/", textContent: "STREAMINGINDO" }),
      links,
      searchForm,
      drop
    );
    document.body.prepend(nav);
    const onScroll = () => nav.classList.toggle("solid", scrollY > 20);
    addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }

  let sokujaHeroTimer = 0;
  function buildSokujaHero(films) {
    if (!films.length) return el("section", { className: "si-state-msg", textContent: "Katalog unggulan belum tersedia." });
    let idx = 0;
    let paused = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let hovering = false;

    const bgImg = el("img", {
      className: "si-hero-bg",
      alt: films[0].title,
      src: films[0].src,
      loading: "eager",
      decoding: "async",
      attrs: { fetchpriority: "high" },
    });
    const title = el("h1", { textContent: films[0].title });
    const play = el("a", { className: "si-btn", href: films[0].href, textContent: "Putar" });
    const info = el("button", {
      type: "button",
      className: "si-btn alt",
      textContent: "Detail",
      onclick: () => openSokujaModal(films[idx]),
    });

    const pauseBtn = films.length > 1 ? SI.buildPauseButton(paused, () => {
      paused = !paused;
      return paused;
    }) : "";

    const hero = el("section", { className: "si-hero" },
      bgImg,
      el("div", { className: "si-hero-copy" },
        title,
        el("div", { className: "si-actions" }, play, info, pauseBtn)
      )
    );

    const showFilm = (nextIdx) => {
      idx = (nextIdx + films.length) % films.length;
      const pick = films[idx];
      bgImg.src = pick.src;
      bgImg.alt = pick.title;
      title.textContent = pick.title;
      play.href = pick.href;
    };

    hero.addEventListener("mouseenter", () => { hovering = true; });
    hero.addEventListener("mouseleave", () => { hovering = false; });
    hero.addEventListener("focusin", () => { hovering = true; });
    hero.addEventListener("focusout", () => { hovering = false; });

    clearInterval(sokujaHeroTimer);
    if (films.length > 1) {
      sokujaHeroTimer = setInterval(() => {
        if (paused || hovering || document.hidden || document.getElementById("si-modal")?.open) return;
        showFilm(idx + 1);
      }, 6000);
    }
    return hero;
  }

  function enhanceSokujaSubpageStage() {
    document.querySelectorAll(".si-ribbon").forEach((ribbon) => ribbon.remove());
    if (document.querySelector(".si-stage-head")) return;
    const rawH1 = document.querySelector("main h1, #main-content h1, h1")?.textContent?.trim() || "Katalog StreamingIndo";
    const is404 = /404|tidak ditemukan/i.test(document.title + " " + rawH1);
    const head = el("section", { className: "si-stage-head" },
      el("h1", { textContent: is404 ? "Jelajah Katalog Alternatif" : rename(rawH1) }),
      el("p", { textContent: is404 ? "Rute yang diminta tidak tersedia di server ini; pilih katalog aktif di bawah." : "Katalog StreamingIndo dengan fitur bawaan tetap aktif." })
    );
    document.getElementById("si-nav")?.after(head);
  }

  function buildNonDestructiveGenreIndex() {
    if (!/\/genre\/?$/i.test(location.pathname) || document.querySelector(".si-genre-index")) return false;
    const seen = new Map();
    document.querySelectorAll("main a[href*='/genre/'], #main-content a[href*='/genre/'], a[href*='/genre/']").forEach((a) => {
      if (a.closest("#si-nav, .si-genre-index")) return;
      const href = safeHref(a.href);
      if (!href || seen.has(href)) return;
      const raw = (a.textContent || "").replace(/\s+/g, " ").trim();
      const match = raw.match(/^(.*?)\s+(\d+)$/);
      const name = (match ? match[1] : raw).trim();
      const count = match ? match[2] : "";
      if (name && name.length <= 42 && !/daftar genre/i.test(name)) {
        seen.set(href, { href, name, count });
      }
    });

    const links = [...seen.values()];
    if (links.length < 6) return false;
    document.documentElement.classList.add("si-genre-page");

    const grouped = new Map();
    links.sort((a, b) => a.name.localeCompare(b.name)).forEach((g) => {
      const ch = g.name[0].toUpperCase();
      const letter = /[A-Z]/.test(ch) ? ch : "#";
      if (!grouped.has(letter)) grouped.set(letter, []);
      grouped.get(letter).push(g);
    });

    const wrap = el("section", { className: "si-genre-index", attrs: { "aria-label": "Indeks Genre Cepat" } });
    let idx = 0;
    [...grouped.keys()].sort((a, b) => (a === "#" ? 1 : b === "#" ? -1 : a.localeCompare(b))).forEach((letter) => {
      const items = grouped.get(letter);
      const grid = el("div", { className: "si-genre-grid" });
      items.forEach((item) => {
        const tile = el("a", { className: "si-genre-tile", href: item.href });
        tile.style.setProperty("--si-i", String(idx++));
        tile.append(
          el("span", { textContent: item.name }),
          item.count ? el("span", { className: "si-genre-count", textContent: item.count }) : ""
        );
        grid.append(tile);
      });
      wrap.append(
        el("div", { className: "si-letter-band" },
          el("div", { className: "si-letter-head" },
            el("span", { className: "si-letter-badge", textContent: letter }),
            el("span", { className: "si-genre-count", textContent: `${items.length} kategori` })
          ),
          grid
        )
      );
    });

    const anchor = document.querySelector(".si-stage-head") || document.getElementById("si-nav");
    anchor?.after(wrap);
    return true;
  }

  function dockCommentBox(stage) {
    const dock = stage.querySelector(".si-chat-dock");
    if (!dock) return;
    let commentHost = document.querySelector("#comments, .comments-area, #disqus_thread, #respond, .comment-respond, .comment-box, [class*='comment-section' i]");
    if (!commentHost) {
      const candidates = [...document.querySelectorAll("section, div")].filter((node) => {
        if (node.closest("#si-nav, .si-watch-stage, #si-modal")) return false;
        if (node.contains(stage) || node.querySelector("iframe.si-player, video.si-player, main, #main-content, #si-nav")) return false;
        const txt = (node.textContent || "").toLowerCase();
        return txt.includes("komentar") && (node.querySelector("textarea") || txt.includes("belum ada komentar"));
      });
      commentHost = candidates.find((c) => !candidates.some((other) => other !== c && c.contains(other))) || null;
    }
    if (commentHost && commentHost.parentElement !== dock && !commentHost.contains(dock)) {
      dock.append(commentHost);
    }
  }

  function enhanceSokujaPlayer() {
    const candidates = [...document.querySelectorAll("iframe, video")].filter(SI.isRealPlayerCandidate);
    const player = candidates[0];
    if (!player) return false;
    document.documentElement.classList.add("si-watch-page");
    player.classList.add("si-player");

    let stage = document.querySelector(".si-watch-stage");
    if (!stage) {
      stage = el("section", { className: "si-watch-stage", attrs: { "aria-label": "Pemutar StreamingIndo" } });
      document.getElementById("si-nav")?.after(stage);
    }

    let grid = stage.querySelector(".si-watch-grid");
    let dock = stage.querySelector(".si-chat-dock");
    if (!grid) {
      const dockClose = el("button", {
        type: "button",
        className: "si-btn alt",
        textContent: "Tutup",
        onclick: () => document.documentElement.classList.toggle("si-chat-collapsed"),
      });
      dock = el("aside", { className: "si-chat-dock", attrs: { "aria-label": "Chat episode" } },
        el("div", { className: "si-chat-dock-head" }, el("span", { textContent: "Chat Episode" }), dockClose)
      );
      grid = el("div", { className: "si-watch-grid" }, player, dock);
      stage.prepend(grid);
    } else if (player.parentElement !== grid) {
      grid.prepend(player);
    }

    dockCommentBox(stage);

    if (!document.getElementById("si-watch")) {
      const heading = rename((document.querySelector("h1")?.textContent || document.title.split("|")[0]).trim());
      const fullBtn = el("button", {
        type: "button",
        className: "si-btn",
        textContent: "Layar penuh",
        onclick: () => {
          player.requestFullscreen?.().catch(() => { fullBtn.textContent = "Layar penuh ditolak"; });
        },
      });
      const cinemaBtn = el("button", {
        type: "button",
        className: "si-btn alt si-lamp",
        textContent: "Mode bioskop",
        onclick: () => {
          const on = document.documentElement.classList.toggle("si-cinema");
          cinemaBtn.textContent = on ? "Nyalakan lampu" : "Mode bioskop";
        },
      });
      const chatBtn = el("button", {
        type: "button",
        className: "si-btn alt",
        textContent: "Chat",
        onclick: () => document.documentElement.classList.toggle("si-chat-collapsed"),
      });
      const extrasBtn = el("button", {
        type: "button",
        className: "si-btn alt",
        textContent: "Download & Info",
        onclick: () => document.documentElement.classList.toggle("si-show-extras"),
      });
      stage.append(el("div", { id: "si-watch" },
        el("h1", { textContent: heading }),
        el("div", { className: "si-actions" }, fullBtn, cinemaBtn, chatBtn, extrasBtn)
      ));
    }
    SI.hideWatchClutter(document.body);
    return true;
  }

  let sokujaApplying = false;
  function applySokujaShell() {
    if (sokujaApplying || SI.isAuthPage() || SI.isChallengePage() || !document.body) return;
    sokujaApplying = true;
    try {
      document.documentElement.classList.add("si-target", "si-on", "si-sokuja", "si-ready");
      document.documentElement.classList.remove("si-rebahin");
      SI.markAuthElements();
      SI.hideInfoBoxes(document.body);
      buildSokujaNav();

      if (!document.getElementById("si-modal")) {
        const modal = el("dialog", { id: "si-modal" });
        modal.addEventListener("click", (e) => { if (e.target === modal) modal.close(); });
        document.body.append(modal);
      }

      const cards = findSokujaCards(document);
      const parsed = cards.map(readSokujaCard).filter(Boolean);
      const isHome = location.pathname === "/" && parsed.length >= 6;
      const isWatch = !isHome && enhanceSokujaPlayer();

      document.documentElement.classList.toggle("si-subpage", !isHome && !isWatch);
      if (!isWatch) {
        document.documentElement.classList.remove("si-watch-page", "si-chat-collapsed", "si-show-extras");
        document.querySelector(".si-watch-stage")?.remove();
      }
      if (!isHome) {
        document.documentElement.classList.remove("si-has-home");
        document.getElementById("si-home")?.remove();
        clearInterval(sokujaHeroTimer);
      }
      if (isHome || isWatch) {
        document.querySelector(".si-stage-head")?.remove();
        document.querySelector(".si-genre-index")?.remove();
        document.documentElement.classList.remove("si-genre-page");
      }

      if (!isHome && !isWatch) {
        enhanceSokujaSubpageStage();
        buildNonDestructiveGenreIndex();
      }

      if (isHome && !document.getElementById("si-home")) {
        const seen = new Set();
        const films = parsed.filter((f) => {
          if (seen.has(f.href)) return false;
          seen.add(f.href);
          return true;
        });
        if (films.length) {
          const home = el("main", { id: "si-home" }, buildSokujaHero(films.slice(0, 8)));
          const firstRow = films.slice(0, 18);
          const secondRow = films.slice(18, 36);
          if (firstRow.length) home.append(buildSokujaRow("Pilihan StreamingIndo", firstRow, false));
          if (secondRow.length) home.append(buildSokujaRow("Update Terbaru", secondRow, true));
          document.getElementById("si-nav")?.after(home);
          document.documentElement.classList.add("si-has-home");
        }
      } else if (isHome && document.getElementById("si-home")) {
        document.documentElement.classList.add("si-has-home");
      }

      SI.scrubBranding(document.body);
      SI.syncFloats();
    } finally {
      sokujaApplying = false;
    }
  }

  let sokujaRafPending = false;
  function scheduleSokujaKeep() {
    if (!SI.isSokuja() || SI.isAuthPage() || sokujaRafPending) return;
    sokujaRafPending = true;
    requestAnimationFrame(() => {
      sokujaRafPending = false;
      applySokujaShell();
    });
  }

  function installSokujaKeepAlive() {
    ["pushState", "replaceState"].forEach((fn) => {
      const orig = history[fn];
      if (typeof orig !== "function") return;
      history[fn] = function (...args) {
        const res = orig.apply(this, args);
        SI.resetScrubKey();
        scheduleSokujaKeep();
        return res;
      };
    });
    addEventListener("popstate", () => { SI.resetScrubKey(); scheduleSokujaKeep(); });
    addEventListener("pageshow", () => { SI.resetScrubKey(); scheduleSokujaKeep(); });

    let clutterTimer = 0;
    new MutationObserver((mutations) => {
      if (sokujaApplying) return;
      const needsRestore = !document.documentElement.classList.contains("si-on") ||
        !document.getElementById("si-nav") ||
        mutations.some((m) => [...m.removedNodes].some((n) => n && (n.id === "si-nav" || n.id === "si-home")));
      if (needsRestore) scheduleSokujaKeep();
      if (!clutterTimer && document.documentElement.classList.contains("si-watch-page")) {
        clutterTimer = setTimeout(() => {
          clutterTimer = 0;
          SI.hideWatchClutter(document.body);
        }, 400);
      }
    }).observe(document.documentElement, { childList: true, subtree: true });
  }

  SI.registerSite("sokuja", {
    init() {
      installSokujaKeepAlive();
      applySokujaShell();
      SI.cleanAds();
    },
  });
})();
