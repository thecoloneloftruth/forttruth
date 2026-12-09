(function () {
  "use strict";

  var root = document.documentElement;
  var body = document.body;
  var mqReduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  var mqFine = window.matchMedia("(hover: hover) and (pointer: fine)");
  var reduced = mqReduce.matches;

  /* ------------------------------------------------------------
     Background film: autoplay, muted, looped, with an honest fallback.
     If the browser refuses autoplay, the poster stays and the control
     says "Play film". With reduced motion the film waits for a click.
     ------------------------------------------------------------ */
  var hero = document.querySelector(".hero");
  var video = document.getElementById("hero-video");
  var toggle = document.getElementById("film-toggle");
  var label = toggle ? toggle.querySelector(".film-label") : null;
  var userPaused = false;
  var heroVisible = true;

  function setToggle(state) {
    if (!toggle) return;
    toggle.hidden = false;
    toggle.setAttribute("data-state", state);
    toggle.setAttribute("aria-pressed", state === "playing" ? "false" : "true");
    if (label) label.textContent = state === "playing" ? "Pause film" : "Play film";
  }

  function tryPlay() {
    if (!video) return;
    video.muted = true;
    video.defaultMuted = true;
    var p;
    try { p = video.play(); } catch (e) { setToggle("blocked"); return; }
    if (p && typeof p.then === "function") {
      p.then(function () { setToggle("playing"); }).catch(function () {
        hero.classList.remove("is-playing");
        setToggle("blocked");
      });
    }
  }

  if (video && hero) {
    video.setAttribute("muted", "");
    video.muted = true;
    video.addEventListener("playing", function () { hero.classList.add("is-playing"); setToggle("playing"); });
    video.addEventListener("pause", function () {
      if (userPaused) { hero.classList.remove("is-playing"); setToggle("paused"); }
    });
    video.addEventListener("error", function () { hero.classList.remove("is-playing"); setToggle("blocked"); }, true);
    var source = video.querySelector("source");
    if (source) source.addEventListener("error", function () { hero.classList.remove("is-playing"); setToggle("blocked"); });

    if (reduced) {
      video.removeAttribute("autoplay");
      video.pause();
      userPaused = true;
      setToggle("paused");
    } else {
      if (video.readyState >= 2) tryPlay();
      else video.addEventListener("canplay", function once() { video.removeEventListener("canplay", once); if (!userPaused) tryPlay(); });
      tryPlay();
    }

    toggle.addEventListener("click", function () {
      if (video.paused) { userPaused = false; tryPlay(); }
      else { userPaused = true; video.pause(); }
    });

    document.addEventListener("visibilitychange", function () {
      if (document.hidden) video.pause();
      else if (!userPaused && heroVisible) tryPlay();
    });

    mqReduce.addEventListener && mqReduce.addEventListener("change", function (e) {
      reduced = e.matches;
      if (reduced) { userPaused = true; video.pause(); }
      else { userPaused = false; tryPlay(); }
      kick();
    });
  }

  /* The Duped title never reaches the cover: shrink it to the room it has. */
  var bookWord = document.querySelector(".book-word");
  var book3d = document.querySelector(".book-3d");
  function fitBookWord() {
    if (!bookWord || !book3d) return;
    bookWord.style.fontSize = "";
    if (window.innerWidth <= 760) return;
    var r = document.createRange();
    r.selectNodeContents(bookWord);
    var wordLeft = r.getBoundingClientRect().left;
    var wordWidth = r.getBoundingClientRect().width;
    var stage = book3d.offsetParent;
    var coverLeft = (stage ? stage.getBoundingClientRect().left : 0) + book3d.offsetLeft;
    var room = coverLeft - wordLeft - Math.max(48, window.innerWidth * 0.05);
    if (wordWidth > room && room > 0) {
      var fs = parseFloat(getComputedStyle(bookWord).fontSize);
      bookWord.style.fontSize = Math.floor(fs * room / wordWidth) + "px";
    }
  }
  fitBookWord();
  window.addEventListener("resize", fitBookWord);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitBookWord);

  /* Opening sequence */
  function openHero() { if (hero) hero.classList.add("is-open"); }
  var figureImg = document.querySelector(".hero-figure img");
  if (figureImg && !figureImg.complete) {
    figureImg.addEventListener("load", function () { requestAnimationFrame(openHero); });
    setTimeout(openHero, 1600);
  } else {
    requestAnimationFrame(openHero);
  }

  /* ------------------------------------------------------------
     One scroll engine. Writes CSS variables only when they change.
     ------------------------------------------------------------ */
  var progress = document.getElementById("progress");
  var heroWrap = document.querySelector(".hero-wrap");
  var scenes = Array.prototype.slice.call(document.querySelectorAll("[data-scene]"));
  var voice = document.getElementById("voice");
  var book = document.getElementById("book");
  var record = document.getElementById("archive");
  var screen = document.querySelector(".screen");
  var frame = document.querySelector(".frame");
  var credits = Array.prototype.slice.call(document.querySelectorAll(".credit"));
  var chapterLinks = Array.prototype.slice.call(document.querySelectorAll(".chapters a"));
  var sections = chapterLinks.map(function (a) { return document.querySelector(a.getAttribute("href")); });
  var paperSections = [book, record].filter(Boolean);
  var cache = new WeakMap();
  var closeEl = document.querySelector(".close");
  var deck = Array.prototype.slice.call(document.querySelectorAll("main > section"));
  deck.forEach(function (el) { el.classList.add("deck-card"); });
  function measureDeck() { deck.forEach(function (el) { el.style.setProperty("--h", el.offsetHeight + "px"); }); }
  measureDeck();
  window.addEventListener("resize", measureDeck);
  if ("ResizeObserver" in window) {
    var deckRO = new ResizeObserver(function () { measureDeck(); kick(); });
    deck.forEach(function (el) { deckRO.observe(el); });
  }
  var ticking = false;
  var mx = 0, my = 0, tmx = 0, tmy = 0;

  function setVar(el, name, value) {
    var key = cache.get(el) || {};
    var v = Math.round(value * 1000) / 1000;
    if (key[name] === v) return;
    key[name] = v;
    cache.set(el, key);
    el.style.setProperty(name, String(v));
  }
  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }

  function frameUpdate() {
    ticking = false;
    var vh = window.innerHeight;
    var y = window.scrollY;

    // hero: 0 at top, 1 when the next scene has covered it
    if (hero && heroWrap && !reduced) {
      var range = Math.max(1, heroWrap.offsetHeight - vh * 0.5);
      var hp = clamp01(y / range);
      setVar(hero, "--p", hp);
      mx += (tmx - mx) * 0.08; my += (tmy - my) * 0.08;
      setVar(hero, "--mx", mx); setVar(hero, "--my", my);
      if (Math.abs(tmx - mx) > 0.002 || Math.abs(tmy - my) > 0.002) kick();
    }
    var heroRect = hero ? hero.getBoundingClientRect() : null;
    var heroIsVisible = !!heroRect && heroRect.bottom > 0 && y < (heroWrap ? heroWrap.offsetHeight : vh);
    // the poster is covered once the next scene reaches the top
    var firstCard = document.getElementById("book");
    if (firstCard) heroIsVisible = heroIsVisible && firstCard.getBoundingClientRect().top > 0;
    if (video && heroIsVisible !== heroVisible) {
      heroVisible = heroIsVisible;
      if (!heroVisible) video.pause();
      else if (!userPaused && !document.hidden) tryPlay();
    }

    body.classList.toggle("past-hero", y > vh * 0.6);

    // pinned voice scene: progress through its sticky run
    if (voice && !reduced) {
      var r = voice.getBoundingClientRect();
      setVar(voice, "--p", clamp01(-r.top / Math.max(1, r.height - vh)));
    }
    // generic scenes: 0 entering at bottom, 1 when top reaches viewport top
    if (!reduced) {
      [book, record].forEach(function (el) {
        if (!el) return;
        var rr = el.getBoundingClientRect();
        var e = clamp01((vh - rr.top) / (vh * 0.9));
        setVar(el, "--wipe", e);
        setVar(el, "--p", clamp01((vh - rr.top) / (vh + rr.height)));
      });
      if (screen && frame) {
        var sr = screen.getBoundingClientRect();
        setVar(frame, "--reveal", clamp01((vh - sr.top) / (vh * 0.75)));
      }
      var close = document.querySelector(".close");
      if (close) {
        var cr = close.getBoundingClientRect();
        setVar(close, "--p", clamp01((vh - cr.top) / Math.max(1, cr.height)));
      }
      var connect = document.getElementById("connect");
      if (connect) {
        var kr = connect.getBoundingClientRect();
        setVar(connect, "--p", clamp01((vh - kr.top) / (vh * 0.85)));
      }
    }

    // card over card: how far the next scene covers this one
    var topCard = null;
    deck.forEach(function (el, i) {
      var r0 = el.getBoundingClientRect();
      if (r0.top <= 40 && r0.bottom > 40) topCard = el;
      if (reduced) return;
      var next = deck[i + 1] || closeEl;
      if (!next) return;
      setVar(el, "--cover", clamp01((vh - next.getBoundingClientRect().top) / vh));
    });
    // on paper: switch the top bar to ink (only the card on top counts)
    body.classList.toggle("on-paper", !!topCard && paperSections.indexOf(topCard) !== -1);

    // credits roll: the row nearest the reading line is lit
    if (credits.length) {
      var line = vh * 0.45, best = null, bestD = Infinity;
      credits.forEach(function (c) {
        var cr2 = c.getBoundingClientRect();
        var d = Math.abs(cr2.top + Math.min(cr2.height, 90) / 2 - line);
        if (d < bestD) { bestD = d; best = c; }
      });
      var listRect = credits[0].parentNode.getBoundingClientRect();
      var inList = listRect.top < vh * 0.8 && listRect.bottom > vh * 0.2;
      credits.forEach(function (c) { c.classList.toggle("is-active", inList && c === best); });
    }

    // progress bar and chapter state
    var max = document.documentElement.scrollHeight - vh;
    if (progress) progress.style.transform = "scaleX(" + (max > 0 ? y / max : 0).toFixed(4) + ")";
    var current = null;
    sections.forEach(function (s, i) { if (s && s.getBoundingClientRect().top < 140) current = i; });
    chapterLinks.forEach(function (a, i) {
      if (i === current) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current");
    });
  }

  function kick() {
    if (!ticking) { ticking = true; requestAnimationFrame(frameUpdate); }
  }
  window.addEventListener("scroll", kick, { passive: true });
  window.addEventListener("resize", kick);
  if (hero) {
    hero.addEventListener("pointermove", function (e) {
      if (!mqFine.matches || reduced) return;
      tmx = (e.clientX / window.innerWidth) * 2 - 1;
      tmy = (e.clientY / window.innerHeight) * 2 - 1;
      kick();
    });
    hero.addEventListener("pointerleave", function () { tmx = 0; tmy = 0; kick(); });
  }
  kick();

  /* Reveals and chapter rules */
  var revealTargets = document.querySelectorAll("[data-reveal], .chapter-mark, .latest, .book");
  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add("is-in"); io.unobserve(en.target); }
      });
    }, { rootMargin: "0px 0px -12% 0px", threshold: 0.05 });
    revealTargets.forEach(function (el) { io.observe(el); });
  } else {
    revealTargets.forEach(function (el) { el.classList.add("is-in"); });
  }

  /* ------------------------------------------------------------
     Official YouTube player, only after a click.
     ------------------------------------------------------------ */
  var player = document.getElementById("player");
  var play = document.getElementById("play");
  if (play && player) {
    play.addEventListener("click", function () {
      var id = play.getAttribute("data-video");
      var f = document.createElement("iframe");
      f.src = "https://www.youtube-nocookie.com/embed/" + id + "?autoplay=1&rel=0&modestbranding=1";
      f.title = play.getAttribute("data-title") || "Official video";
      f.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
      f.allowFullscreen = true;
      player.replaceChildren(f);
      if (video && !video.paused) { userPaused = true; video.pause(); }
    });
  }

  /* ------------------------------------------------------------
     The record: 103 episodes, search and years.
     ------------------------------------------------------------ */
  var list = document.getElementById("ledger");
  var status = document.getElementById("archive-status");
  var search = document.getElementById("search");
  var years = document.getElementById("years");
  if (!list) return;

  var episodes = [];
  var activeYear = "all";
  var fmtDate = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Chicago", day: "2-digit", month: "short", year: "numeric" });
  var fmtYear = new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", year: "numeric" });
  function chicagoDate(iso) { return fmtDate.format(new Date(iso)); }
  function chicagoYear(iso) { return fmtYear.format(new Date(iso)); }

  function render() {
    var q = (search && search.value || "").trim().toLowerCase();
    var shown = episodes.filter(function (ep) {
      var yearOk = activeYear === "all" || chicagoYear(ep.released) === activeYear;
      var textOk = !q || ep.title.toLowerCase().indexOf(q) !== -1;
      return yearOk && textOk;
    });
    var frag = document.createDocumentFragment();
    var lastYear = "";
    shown.forEach(function (ep) {
      var year = chicagoYear(ep.released);
      if (year !== lastYear) {
        var head = document.createElement("li");
        head.className = "year";
        head.textContent = year;
        frag.appendChild(head);
        lastYear = year;
      }
      var item = document.createElement("li");
      var time = document.createElement("time");
      time.dateTime = ep.released;
      time.textContent = chicagoDate(ep.released);
      var link = document.createElement("a");
      link.href = ep.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = ep.title;
      item.append(time, link);
      frag.appendChild(item);
    });
    list.replaceChildren(frag);
    if (status) status.textContent = shown.length + (shown.length === 1 ? " episode" : " episodes");
    kick();
  }

  function pressYear(btn) {
    years.querySelectorAll("button").forEach(function (n) { n.setAttribute("aria-pressed", n === btn ? "true" : "false"); });
  }

  fetch("data/episodes.json")
    .then(function (res) { if (!res.ok) throw new Error("catalog"); return res.json(); })
    .then(function (data) {
      episodes = data.episodes || [];
      var set = {};
      episodes.forEach(function (ep) { set[chicagoYear(ep.released)] = true; });
      Object.keys(set).sort().reverse().forEach(function (year) {
        var b = document.createElement("button");
        b.type = "button";
        b.textContent = year;
        b.setAttribute("aria-pressed", "false");
        b.addEventListener("click", function () {
          activeYear = activeYear === year ? "all" : year;
          pressYear(activeYear === "all" ? document.getElementById("year-all") : b);
          render();
        });
        years.appendChild(b);
      });
      render();
    })
    .catch(function () { if (status) status.textContent = "The episodes are on Apple Podcasts."; });

  if (search) search.addEventListener("input", render);
  var all = document.getElementById("year-all");
  if (all) all.addEventListener("click", function () { activeYear = "all"; pressYear(all); render(); });
})();
