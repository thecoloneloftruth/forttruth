(function () {
  var progress = document.getElementById("progress");
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function onScroll() {
    var journey = document.querySelector(".journey");
    if (journey) {
      var past = journey.getBoundingClientRect().bottom <= 8;
      document.body.classList.toggle("after-film", past);
    }
    var max = document.documentElement.scrollHeight - window.innerHeight;
    var ratio = max > 0 ? window.scrollY / max : 0;
    if (progress && !reduced) progress.style.transform = "scaleX(" + ratio + ")";
    var current = "";
    document.querySelectorAll("main section[id]").forEach(function (section) {
      var top = section.getBoundingClientRect().top;
      if (top < 160) current = section.id;
    });
    document.querySelectorAll(".chapters a").forEach(function (link) {
      var on = link.getAttribute("href") === "#" + current;
      if (on) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
    });
  }

  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });

  var player = document.getElementById("player");
  var play = document.getElementById("play");
  if (play && player) {
    play.addEventListener("click", function () {
      var id = play.getAttribute("data-video");
      var frame = document.createElement("iframe");
      frame.src = "https://www.youtube-nocookie.com/embed/" + id + "?autoplay=1&rel=0&modestbranding=1";
      frame.title = play.getAttribute("data-title") || "Official video";
      frame.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
      player.replaceChildren(frame);
      var note = document.getElementById("player-note");
      if (note) note.hidden = false;
    });
  }

  var list = document.getElementById("ledger");
  var status = document.getElementById("archive-status");
  var search = document.getElementById("search");
  var years = document.getElementById("years");
  if (!list) return;

  var episodes = [];
  var activeYear = "all";

  function chicagoDate(iso) {
    return new Intl.DateTimeFormat("en-GB", {
      timeZone: "America/Chicago",
      day: "2-digit",
      month: "short",
      year: "numeric"
    }).format(new Date(iso));
  }

  function chicagoYear(iso) {
    return new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Chicago",
      year: "numeric"
    }).format(new Date(iso));
  }

  function render() {
    var q = (search && search.value || "").trim().toLowerCase();
    var shown = episodes.filter(function (episode) {
      var yearOk = activeYear === "all" || chicagoYear(episode.released) === activeYear;
      var textOk = !q || episode.title.toLowerCase().indexOf(q) !== -1;
      return yearOk && textOk;
    });
    list.replaceChildren();
    var lastYear = "";
    shown.forEach(function (episode) {
      var year = chicagoYear(episode.released);
      if (year !== lastYear) {
        var head = document.createElement("li");
        head.className = "year";
        head.textContent = year;
        list.appendChild(head);
        lastYear = year;
      }
      var item = document.createElement("li");
      var time = document.createElement("time");
      time.dateTime = episode.released;
      time.textContent = chicagoDate(episode.released);
      var link = document.createElement("a");
      link.href = episode.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = episode.title;
      item.append(time, link);
      list.appendChild(item);
    });
    if (status) {
      status.textContent = shown.length + (shown.length === 1 ? " episode" : " episodes");
    }
  }

  fetch("data/episodes.json")
    .then(function (response) {
      if (!response.ok) throw new Error("catalog");
      return response.json();
    })
    .then(function (data) {
      episodes = data.episodes || [];
      var set = {};
      episodes.forEach(function (episode) {
        set[chicagoYear(episode.released)] = true;
      });
      Object.keys(set).sort().reverse().forEach(function (year) {
        var button = document.createElement("button");
        button.type = "button";
        button.textContent = year;
        button.setAttribute("aria-pressed", "false");
        button.addEventListener("click", function () {
          activeYear = activeYear === year ? "all" : year;
          years.querySelectorAll("button").forEach(function (node) {
            node.setAttribute("aria-pressed", node === button && activeYear === year ? "true" : "false");
          });
          var all = document.getElementById("year-all");
          if (all) all.setAttribute("aria-pressed", activeYear === "all" ? "true" : "false");
          render();
        });
        years.appendChild(button);
      });
      render();
    })
    .catch(function () {
      if (status) {
        status.textContent = "The episodes are on Apple Podcasts.";
      }
    });

  if (search) search.addEventListener("input", render);
  var all = document.getElementById("year-all");
  if (all) {
    all.addEventListener("click", function () {
      activeYear = "all";
      years.querySelectorAll("button").forEach(function (node) {
        node.setAttribute("aria-pressed", node === all ? "true" : "false");
      });
      render();
    });
  }

  if (reduced && progress) progress.style.transform = "scaleX(0)";
})();
