// The home page's own behaviour: which chapter is on screen, the two parts named at the top, the
// pictures that open larger, and the clock and pointer the points of light follow (stardust.js).
(function () {
  const root = document.documentElement, sky = document.querySelector(".sky"), viewer = document.querySelector(".viewer");
  const chapters = [...document.querySelectorAll("main > section")], parts = [...document.querySelectorAll(".part")];
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };

  // What the points follow: the clock, the page's position in chapters, the window and the pointer.
  const view = { time: 0, position: 0, width: 1, height: 1, ratio: 1, tall: true, top: 0, free: [], x: 0, y: 0, hover: 0 };
  let canvas = null, stars = null, quality = 1, aim = 0, reading = null, shape = null, pointer = { x: 0, y: 0, on: 0 }, last = 0;

  function size() {
    view.width = innerWidth; view.height = sky.clientHeight;
    view.tall = view.width < view.height;
    view.ratio = Math.min(devicePixelRatio || 1, 2) * quality;
    // How much height the header takes, and how far down each chapter's words start.
    view.top = view.tall ? 62 : 0;
    view.free = chapters.map((c) => c.firstElementChild.offsetTop - c.offsetTop);
    if (!stars) return;
    canvas.width = Math.round(view.width * view.ratio); canvas.height = Math.round(view.height * view.ratio);
    stars.resize();
  }

  // The page rests on each chapter, then changes to the next one between them.
  function place() {
    let i = 0;
    while (i < chapters.length - 1 && chapters[i + 1].offsetTop <= scrollY + 1) i++;
    const part = clamp((scrollY - chapters[i].offsetTop) / chapters[i].offsetHeight), at = i + part;
    reading = { chapter: chapters[i], part, top: chapters[i].offsetTop };
    aim = Math.min(chapters.length - 1, i + smooth(0.12, 0.88, part));
    const near = Math.min(chapters.length - 1, Math.round(at)), here = chapters[near];
    chapters.forEach((c, k) => {
      const on = c === here && Math.abs(at - k) < 0.24, loop = c.querySelector(".loop");
      c.classList.toggle("on", on);
      if (loop && on && !calm.matches) loop.play().catch(() => {});
      else if (loop) loop.pause();
    });
    parts.forEach((p) => { if (p.dataset.part === here.dataset.part) p.setAttribute("aria-current", "true"); else p.removeAttribute("aria-current"); });
    // Each chapter after a part's opening fills one of its bars.
    parts.forEach((p) => {
      const opens = chapters.findIndex((c) => c.id === p.dataset.part);
      p.querySelectorAll("i").forEach((bar, k) => bar.style.setProperty("--read", clamp(aim - opens - k).toFixed(3)));
    });
  }

  function step(seconds) {
    const ease = (rate) => 1 - Math.exp(-seconds * rate);
    if (!calm.matches) view.time += seconds;
    view.position += (aim - view.position) * ease(7);
    if (Math.abs(aim - view.position) < 1e-4) view.position = aim;
    view.x += (pointer.x - view.x) * ease(12); view.y += (pointer.y - view.y) * ease(12);
    view.hover += (pointer.on - view.hover) * ease(pointer.on ? 8 : 2.5);
  }

  // If a device can't keep up, draw fewer pixels rather than fewer frames, unless that doesn't help.
  let times = [], before = 0;
  function pace(seconds) {
    if (before === Infinity || times.push(seconds) < 45) return;
    const typical = times.sort((a, b) => a - b)[22];
    times = [];
    if (before && typical > before * 0.9) { quality /= 0.8; before = Infinity; size(); }
    else if (typical > 0.024 && quality > 0.5) { quality *= 0.8; before = typical; size(); }
  }
  function frame(now) {
    const seconds = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (stars && !window.stepped) { step(seconds); stars.draw(); pace(seconds); }
    requestAnimationFrame(frame);
  }

  // The points are laid out for a tall or a wide window, so turning a phone starts them again.
  async function start() {
    const own = document.createElement("canvas"), tall = shape = view.tall;
    const icons = [...document.querySelectorAll(".app-list li")].map((li) => ({ src: li.dataset.icon, letters: li.dataset.letters, colour: li.dataset.colour }));
    const made = await window.Stardust.create(own, view, chapters.map((c) => c.dataset.scene), { portrait: "assets/work/portrait.webp?v=2", icons });
    if (!made || shape !== tall) return;
    if (canvas) canvas.remove();
    canvas = own; stars = made; root.classList.add("live");
    size(); place(); view.position = aim; stars.draw();
    sky.append(canvas);
    // Phones can take the graphics away from a page in the background: start again when they do.
    own.addEventListener("webglcontextlost", () => { if (canvas === own) { stars = null; own.remove(); start(); } }, { once: true });
  }

  addEventListener("resize", () => {
    // Turning a phone changes how tall the chapters are: stay on the same one.
    const { chapter, part, top } = reading;
    if (chapter.offsetTop !== top) scrollTo({ top: chapter.offsetTop + part * chapter.offsetHeight, behavior: "instant" });
    size(); place();
    if (stars && shape !== view.tall) start();
  });
  addEventListener("scroll", place, { passive: true });
  const follow = (e) => {
    pointer.x = e.clientX; pointer.y = e.clientY;
    if (view.hover < 0.02) { view.x = pointer.x; view.y = pointer.y; }
    pointer.on = 1;
  };
  const leave = () => { pointer.on = 0; };
  addEventListener("pointermove", follow, { passive: true });
  addEventListener("pointerdown", follow, { passive: true });
  addEventListener("touchmove", (e) => follow(e.touches[0]), { passive: true });
  addEventListener("touchend", leave, { passive: true });
  addEventListener("touchcancel", leave, { passive: true });
  root.addEventListener("pointerleave", leave);
  calm.addEventListener("change", place);

  // A chapter's picture or loop, larger.
  document.querySelectorAll(".peek").forEach((button) => button.addEventListener("click", () => {
    const large = button.firstElementChild.cloneNode(true);
    if (large.tagName === "VIDEO") { large.muted = true; large.autoplay = !calm.matches; large.controls = calm.matches; }
    viewer.lastElementChild.replaceChildren(large);
    viewer.showModal();
  }));
  viewer.addEventListener("click", (e) => { if (e.target.tagName !== "VIDEO") viewer.close(); });
  viewer.addEventListener("close", () => viewer.lastElementChild.replaceChildren());

  size(); place();
  requestAnimationFrame(frame);
  start().catch((error) => console.error(error));

  // Lets a script move the clock by hand, to take stills: set window.stepped first.
  window.drawAt = (time, position, hover) => { place(); Object.assign(view, { time, position: position === undefined ? aim : position }, hover || { hover: 0 }); stars.draw(); };
})();
