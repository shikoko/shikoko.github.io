// The CV's theme button: switches between light and dark, and remembers the choice on this device.
// The saved choice is applied in the page's <head>, before anything is drawn; this file is loaded
// at the end of the page. The home page is always dark and doesn't use it.
(function () {
  var root = document.documentElement;
  var toggle = document.querySelector(".theme-toggle");
  if (!toggle) return;
  var label = toggle.querySelector(".theme-label");
  var systemDark = window.matchMedia("(prefers-color-scheme: dark)");
  // The page names its light and dark colours for the browser's own bars in its theme-color tags.
  var bars = document.querySelectorAll('meta[name="theme-color"]');
  var barColour = { light: "", dark: "" };
  bars.forEach(function (m) { barColour[/dark/.test(m.media) ? "dark" : "light"] = m.content; });
  function isDark() { return root.dataset.theme ? root.dataset.theme === "dark" : systemDark.matches; }
  function showTheme() {
    var dark = isDark();
    label.textContent = dark ? "Use the light theme" : "Use the dark theme";
    toggle.title = label.textContent;
    bars.forEach(function (m) { m.content = barColour[dark ? "dark" : "light"]; });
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

  // Switching reveals the new theme from the button. Without view transitions, or with reduced
  // motion, it switches at once.
  toggle.addEventListener("click", function () {
    var next = isDark() ? "light" : "dark";
    if (!document.startViewTransition || reduceMotion.matches) return setTheme(next);
    var r = toggle.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    var reveal = circle(x, y);
    document.startViewTransition(function () { setTheme(next); }).ready.then(function () {
      root.animate(reveal.keyframes, { duration: reveal.duration, easing: reveal.easing, pseudoElement: "::view-transition-new(root)" });
    }).catch(function () {});
  });
  if (systemDark.addEventListener) systemDark.addEventListener("change", showTheme);
  toggle.hidden = false;
  showTheme();
})();
