// The theme button, shared by the home page and the CV: switches between light and dark, and
// remembers the choice on this device. The saved choice is applied in each page's <head>, before
// anything is drawn; this file is loaded at the end of the page.
(function () {
  var root = document.documentElement;
  var toggle = document.querySelector(".theme-toggle");
  if (!toggle) return;
  var label = toggle.querySelector(".theme-label");
  var systemDark = window.matchMedia("(prefers-color-scheme: dark)");
  // Each page names its light and dark colours for the browser's own bars in its theme-color tags.
  var bars = document.querySelectorAll('meta[name="theme-color"]');
  var barColour = { light: "", dark: "" };
  bars.forEach(function (m) { barColour[/dark/.test(m.media) ? "dark" : "light"] = m.content; });
  function isDark() { return root.dataset.theme ? root.dataset.theme === "dark" : systemDark.matches; }
  function showTheme() {
    var dark = isDark();
    label.textContent = dark ? "Use the light theme" : "Use the dark theme";
    toggle.title = label.textContent;
    bars.forEach(function (m) { m.content = barColour[dark ? "dark" : "light"]; });
    // Lets the page redraw anything it paints itself, such as the home page's dot field.
    document.dispatchEvent(new CustomEvent("themechange", { detail: { dark: dark } }));
  }
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  function setTheme(next) {
    root.dataset.theme = next;
    try { localStorage.setItem("theme", next); } catch (e) {}
    showTheme();
  }

  // The circle reveal: a circle that grows from the button to the farthest corner of the window.
  function circle(x, y) {
    var end = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    var at = " at " + x + "px " + y + "px)";
    return { keyframes: { clipPath: ["circle(0px" + at, "circle(" + end + "px" + at] }, duration: 650, easing: "cubic-bezier(.4, 0, .2, 1)" };
  }

  // The pixel reveal, for a button marked data-reveal="pixels": a circle of square cells that
  // grows from the button, its edge breaking up into scattered cells. Each frame is a clip-path
  // of runs of cells, held with a step until the next one: left to morph between two frames,
  // the browser bends their rectangles into wedges and stripes.
  function pixels(x, y) {
    var size = innerWidth < 700 ? 18 : 24, cols = Math.ceil(innerWidth / size), rows = Math.ceil(innerHeight / size);
    var spread = size * 3, far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + spread + size;
    function noise(i, j) { var s = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453; return s - Math.floor(s); }
    var steps = 16, frames = [];
    for (var f = 0; f <= steps; f++) {
      var r = far * (1 - Math.pow(1 - f / steps, 1.7)), d = "";
      for (var j = 0; j < rows; j++) {
        var start = -1;
        for (var i = 0; i <= cols; i++) {
          var on = i < cols && Math.hypot(i * size + size / 2 - x, j * size + size / 2 - y) + noise(i, j) * spread < r;
          if (on && start < 0) start = i;
          if (!on && start >= 0) {
            d += "M" + start * size + " " + j * size + "h" + (i - start) * size + "v" + size + "h-" + (i - start) * size + "z";
            start = -1;
          }
        }
      }
      frames.push({ clipPath: 'path("' + (d || "M0 0h0v0z") + '")', easing: "steps(1, end)" });
    }
    return { keyframes: frames, duration: 760, easing: "linear" };
  }

  // Switching reveals the new theme from the button. Without view transitions, or with reduced
  // motion, it switches at once.
  toggle.addEventListener("click", function () {
    var next = isDark() ? "light" : "dark";
    if (!document.startViewTransition || reduceMotion.matches) return setTheme(next);
    var r = toggle.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    var reveal = toggle.dataset.reveal === "pixels" ? pixels(x, y) : circle(x, y);
    document.startViewTransition(function () { setTheme(next); }).ready.then(function () {
      root.animate(reveal.keyframes, { duration: reveal.duration, easing: reveal.easing, pseudoElement: "::view-transition-new(root)" });
    }).catch(function () {});
  });
  if (systemDark.addEventListener) systemDark.addEventListener("change", showTheme);
  toggle.hidden = false;
  showTheme();
})();
