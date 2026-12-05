(function () {
  var journey = document.querySelector(".journey");
  var stage = document.getElementById("stage");
  var video = document.getElementById("hero");
  var poster = document.getElementById("poster");
  var ring = document.querySelector(".ring");
  if (!journey || !stage || !video || !poster) return;

  var GATES = [
    "(max-width: 720px)",
    "(orientation: portrait) and (max-width: 1024px)",
    "(orientation: portrait) and (pointer: coarse)",
    "(orientation: landscape) and (pointer: coarse) and (max-height: 560px)",
    "(prefers-reduced-motion: reduce)"
  ];

  var VIDEO_URL = "assets/hero-scrub.mp4";
  var VIDEO_BYTES = 1964186;
  var bands = Array.prototype.slice.call(document.querySelectorAll(".band"));
  var scrubOn = false;
  var started = false;
  var rafId = null;
  var lastTick = 0;
  var target = 0;
  var shown = 0;
  var seekBusy = false;
  var pendingTime = null;
  var heroOnScreen = true;
  var loadK = 0;
  var loadStart = 0;

  function smoothstep(p, e0, e1) {
    var t = Math.min(1, Math.max(0, (p - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  }

  function heroProgress() {
    var range = journey.offsetHeight - stage.offsetHeight;
    var scrolled = window.scrollY - journey.offsetTop;
    if (scrolled < 0) scrolled = 0;
    if (scrolled > range) scrolled = range;
    return range > 0 ? scrolled / range : 0;
  }

  function requestSeek(t) {
    if (!video.duration || !isFinite(t)) return;
    if (seekBusy) {
      pendingTime = t;
      return;
    }
    seekBusy = true;
    video.currentTime = t;
  }

  video.addEventListener("seeked", function () {
    seekBusy = false;
    if (pendingTime !== null) {
      var next = pendingTime;
      pendingTime = null;
      requestSeek(next);
    }
  });

  video.addEventListener("error", function () {
    seekBusy = false;
    pendingTime = null;
    failVideo();
  });

  function failVideo() {
    if (ring) ring.style.display = "none";
    stage.classList.add("video-failed");
  }

  function updateCaptions(p) {
    var now = performance.now();
    if (!loadStart) loadStart = now;
    loadK = Math.min(1, (now - loadStart) / 700);
    bands.forEach(function (band, index) {
      var a = Number(band.getAttribute("data-a"));
      var b = Number(band.getAttribute("data-b"));
      var f = Math.min(0.02, (b - a) / 3);
      var fadeIn = index === 0 ? 1 : smoothstep(p, a, a + f);
      var fadeOut = index === bands.length - 1 ? 1 : 1 - smoothstep(p, b - f, b);
      var opacity = fadeIn * fadeOut;
      var ramp = Math.min(0.025, (b - a) * 0.35);
      var k = Math.min(1, Math.max(0, (p - a) / (ramp || 0.02)));
      if (index === 0) k = Math.max(k, loadK);
      if (band.op !== undefined && Math.abs(band.op - opacity) < 0.01 && Math.abs(band.k - k) < 0.008) return;
      band.op = opacity;
      band.k = k;
      band.style.opacity = String(opacity);
      band.style.setProperty("--k", String(k));
    });
  }

  function tick(now) {
    var dt = Math.min(100, now - (lastTick || now));
    lastTick = now;
    var k = 0.16;
    shown += (target - shown) * (1 - Math.pow(1 - k, dt / 16.667));
    if (Math.abs(target - shown) < 0.0005) {
      shown = target;
      rafId = null;
      lastTick = 0;
    } else {
      rafId = requestAnimationFrame(tick);
    }
    requestSeek(shown * video.duration);
    updateCaptions(shown);
  }

  function onScroll() {
    target = heroProgress();
    if (rafId === null && heroOnScreen) rafId = requestAnimationFrame(tick);
  }

  function startBlobFetch() {
    if (started) return;
    started = true;
    fetch(VIDEO_URL)
      .then(function (response) {
        if (!response.ok) throw new Error("video");
        var total = Number(response.headers.get("Content-Length")) || VIDEO_BYTES;
        if (!response.body || !response.body.getReader) return response.blob();
        var reader = response.body.getReader();
        var chunks = [];
        var got = 0;
        var lastRing = 0;
        function pump() {
          return reader.read().then(function (part) {
            if (part.done) return new Blob(chunks);
            chunks.push(part.value);
            got += part.value.length;
            var frac = Math.min(1, got / total);
            var stamp = performance.now();
            if (ring && (stamp - lastRing > 100 || frac === 1)) {
              lastRing = stamp;
              ring.style.setProperty("--ld", String(Math.round(126 * (1 - frac))));
            }
            return pump();
          });
        }
        return pump();
      })
      .then(function (blob) {
        if (ring) ring.style.setProperty("--ld", "0");
        video.src = URL.createObjectURL(blob);
        video.load();
        video.addEventListener("canplay", function () {
          requestSeek(heroProgress() * video.duration);
          stage.classList.add("video-ready");
        }, { once: true });
      })
      .catch(failVideo);
  }

  function initHeroOnce() {
    poster.style.backgroundImage = "url('assets/hero-poster.jpg')";
    var posterImg = new Image();
    posterImg.onload = startBlobFetch;
    posterImg.onerror = startBlobFetch;
    posterImg.src = "assets/hero-poster.jpg";
    setTimeout(startBlobFetch, 4000);
  }

  function enableScrub() {
    if (scrubOn) return;
    scrubOn = true;
    initHeroOnce();
    window.addEventListener("scroll", onScroll, { passive: true });
    bands.forEach(function (band) {
      band.op = -1;
      band.k = -1;
    });
    updateCaptions(heroProgress());
    onScroll();
  }

  function disableScrub() {
    if (!scrubOn) return;
    scrubOn = false;
    window.removeEventListener("scroll", onScroll);
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function applyHeroMode() {
    var gated = GATES.some(function (query) {
      return window.matchMedia(query).matches;
    });
    if (gated) disableScrub();
    else enableScrub();
  }

  var lists = GATES.map(function (query) {
    return window.matchMedia(query);
  });
  lists.forEach(function (list) {
    list.addEventListener("change", applyHeroMode);
  });

  if ("IntersectionObserver" in window) {
    var watch = new IntersectionObserver(function (entries) {
      heroOnScreen = entries.some(function (entry) { return entry.isIntersecting; });
      if (!heroOnScreen && rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    });
    watch.observe(stage);
  }

  applyHeroMode();
})();
