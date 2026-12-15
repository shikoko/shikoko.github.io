// The home page's own behaviour: the dot field, the pixel cursor and its brackets, the portrait's
// lens, the STEM loops and the marker on the section being read. The theme button is theme.js.
(function () {
  var root = document.documentElement;
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  var finePointer = window.matchMedia("(pointer: fine)");

  // Dot field: a fixed grid of small dots. Only the ones near the pointer grow and brighten,
  // and they settle back when the pointer leaves the window.
  var field = document.querySelector(".dot-field"), ctx = field.getContext("2d");
  var GAP = 22, REACH = 190;
  var width = 0, height = 0, ratio = 1, colour = "160, 172, 194", rest = 0.16, gain = 0.6;
  var px = 0, py = 0, gx = 0, gy = 0, glow = 0, want = 0, queued = false;
  function readColours() {
    var style = getComputedStyle(root);
    colour = style.getPropertyValue("--dot").trim();
    rest = parseFloat(style.getPropertyValue("--dot-rest"));
    gain = parseFloat(style.getPropertyValue("--dot-gain"));
  }
  function draw() {
    ctx.clearRect(0, 0, field.width, field.height);
    var size = Math.max(1, Math.round(1.5 * ratio)), near = [];
    ctx.fillStyle = "rgba(" + colour + ", " + rest + ")";
    for (var y = GAP / 2; y < height; y += GAP) {
      for (var x = GAP / 2; x < width; x += GAP) {
        var k = glow > 0 ? glow * Math.max(0, 1 - Math.hypot(x - gx, y - gy) / REACH) : 0;
        if (k > 0.02) { near.push(x, y, k); continue; }
        ctx.fillRect(Math.round(x * ratio - size / 2), Math.round(y * ratio - size / 2), size, size);
      }
    }
    for (var i = 0; i < near.length; i += 3) {
      var s = Math.round((1.5 + near[i + 2] * 3) * ratio);
      ctx.fillStyle = "rgba(" + colour + ", " + (rest + near[i + 2] * gain) + ")";
      ctx.fillRect(Math.round(near[i] * ratio - s / 2), Math.round(near[i + 1] * ratio - s / 2), s, s);
    }
  }
  function frame() {
    queued = false;
    var snap = reduceMotion.matches;
    gx += (px - gx) * (snap ? 1 : 0.35);
    gy += (py - gy) * (snap ? 1 : 0.35);
    glow += (want - glow) * (snap ? 1 : 0.16);
    if (Math.abs(want - glow) < 0.01) glow = want;
    draw();
    if (glow !== want || Math.abs(px - gx) > 0.4 || Math.abs(py - gy) > 0.4) queue();
  }
  function queue() { if (!queued) { queued = true; requestAnimationFrame(frame); } }
  function resize() {
    ratio = Math.min(2, window.devicePixelRatio || 1);
    width = innerWidth; height = innerHeight;
    field.width = width * ratio; field.height = height * ratio;
    draw();
  }
  readColours(); resize();
  addEventListener("resize", resize);
  // theme.js switches the theme inside a view transition; redrawing here puts the new colours
  // in the picture of the new page.
  document.addEventListener("themechange", function () { readColours(); draw(); });

  // Cursor: a pixel that follows the pointer and always stays visible. The brackets frame the
  // innermost link or button under it, or else the card it's in, so links inside a card stay usable.
  var cursor = document.querySelector(".cursor"), brackets = document.querySelector(".brackets");
  var readX = document.querySelector(".readout-x"), readY = document.querySelector(".readout-y"), readLabel = document.querySelector(".readout-label");
  var SNAP = "a, button, [data-snap]";
  var target = null, live = false;
  function pad(n) { return String(Math.max(0, Math.round(n))).padStart(4, "0"); }
  function place() {
    cursor.style.transform = "translate(" + px + "px, " + py + "px)";
    if (target) {
      var r = target.getBoundingClientRect(), p = r.height < 30 ? 5 : 7;
      brackets.style.width = r.width + p * 2 + "px";
      brackets.style.height = r.height + p * 2 + "px";
      brackets.style.transform = "translate(" + (r.left - p) + "px, " + (r.top - p) + "px)";
    } else {
      brackets.style.width = "22px"; brackets.style.height = "22px";
      brackets.style.transform = "translate(" + (px - 11) + "px, " + (py - 11) + "px)";
    }
    readX.textContent = pad(px);
    readY.textContent = pad(py + scrollY);
  }
  function aim(t) {
    if (t === target) return;
    target = t;
    brackets.classList.toggle("on", !!t);
    cursor.classList.toggle("on-link", !!t && t.matches("a, button"));
    // Inside the black STEM band the brackets are drawn light in both themes.
    var band = t && t.closest(".stem-band");
    brackets.style.color = !t ? "" : band && band !== t ? "#eef1f6" : getComputedStyle(t).getPropertyValue("--c").trim();
    readLabel.textContent = t ? "→ " + (t.dataset.label || t.textContent.trim().toLowerCase().slice(0, 22)) : "—";
  }
  function leave() { want = 0; queue(); live = false; root.classList.remove("pointer-live"); aim(null); }
  if (finePointer.matches) {
    addEventListener("pointermove", function (e) {
      if (e.pointerType !== "mouse") return;
      // Ignore the event some browsers send at 0,0 before the pointer has really moved.
      if (!live && e.clientX === 0 && e.clientY === 0) return;
      if (!live) { live = true; root.classList.add("pointer-live"); gx = e.clientX; gy = e.clientY; }
      px = e.clientX; py = e.clientY; want = 1; queue();
      aim(e.target.closest ? e.target.closest(SNAP) : null);
      place();
    }, { passive: true });
    addEventListener("scroll", function () {
      if (!live) return;
      var under = document.elementFromPoint(px, py);
      aim(under ? under.closest(SNAP) : null);
      place();
    }, { passive: true });
    document.addEventListener("mouseout", function (e) { if (!e.relatedTarget) leave(); });
    addEventListener("blur", leave);
  }

  // Portrait: the photo shows through a lens under the pointer; a tap shows all of it.
  var portrait = document.querySelector(".portrait");
  portrait.addEventListener("pointermove", function (e) {
    if (e.pointerType !== "mouse") return;
    var r = portrait.getBoundingClientRect();
    portrait.style.setProperty("--x", e.clientX - r.left + "px");
    portrait.style.setProperty("--y", e.clientY - r.top + "px");
    portrait.classList.add("lens");
  });
  portrait.addEventListener("pointerleave", function () { portrait.classList.remove("lens"); });
  portrait.addEventListener("click", function () { portrait.classList.toggle("developed"); });

  // The loops play like GIFs while they're on screen, and stop when they scroll away.
  // With reduced motion, or without this script, each shows its still frame instead.
  var loops = document.querySelectorAll("video.loop");
  if ("IntersectionObserver" in window) {
    var seen = new Set();
    var update = function (video) {
      if (seen.has(video) && !reduceMotion.matches) {
        var playing = video.play();
        if (playing) playing.catch(function () {});
      } else {
        video.pause();
      }
    };
    var watcher = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) seen.add(entry.target); else seen.delete(entry.target);
        update(entry.target);
      });
    }, { threshold: 0.2 });
    loops.forEach(function (video) { watcher.observe(video); });
    if (reduceMotion.addEventListener) reduceMotion.addEventListener("change", function () { loops.forEach(update); });
  }

  // Mark the navigation link of the section being read.
  var links = {};
  document.querySelectorAll(".nav a").forEach(function (a) { links[a.hash.slice(1)] = a; });
  var sections = document.querySelectorAll("main > section[id]");
  var pending = false;
  function markCurrent() {
    pending = false;
    var line = innerHeight * 0.35, current = null;
    sections.forEach(function (s) { if (s.getBoundingClientRect().top <= line) current = s; });
    Object.keys(links).forEach(function (id) { links[id].classList.toggle("is-current", !!current && current.id === id); });
  }
  function schedule() { if (!pending) { pending = true; requestAnimationFrame(markCurrent); } }
  addEventListener("scroll", schedule, { passive: true });
  addEventListener("resize", schedule);
  markCurrent();
})();
