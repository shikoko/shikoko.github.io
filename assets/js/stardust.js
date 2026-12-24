// Stardust: the points of light behind the home page. About forty-five thousand of them form a
// scene for each chapter and rearrange into the next one as the page scrolls. home.js drives it.
//
// Every scene keeps the same number of points in two textures: where each point sits, with its
// size, and its colour, with a phase from 0 to 1 that light runs along. The vertex shader mixes
// two scenes, so the page only ever draws one set of points.
window.Stardust = (function () {
  const COLS = 256;
  const SCENES = ["portrait", "tributary", "mathom", "signature", "player", "projector", "icons", "cv", "projects", "apps"];
  const AMBER = "#ffb35c", CYAN = "#5fcfff";

  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
  const light = (h) => [1, 3, 5].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2);
  const blend = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
  const pause = () => new Promise((done) => setTimeout(done));
  const picture = (src) => new Promise((done) => { const i = new Image(); i.onload = () => done(i); i.onerror = () => done(null); i.src = src; });
  // The same "random" numbers on every visit, so the page always looks the way it was checked.
  const random = (seed) => () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  // ---------------------------------------------------------------- the scenes

  async function build(count, tall, art) {
    const R = random(7), TAU = Math.PI * 2;
    const gauss = () => (R() + R() + R() + R() - 2) * 0.87;
    const spots = new Float32Array(count * 4 * SCENES.length), tints = new Uint8Array(count * 4 * SCENES.length);
    let at = 0;
    const put = (x, y, z, size, colour, phase) => {
      const o = at++ * 4;
      spots[o] = x; spots[o + 1] = y; spots[o + 2] = z; spots[o + 3] = size;
      for (let i = 0; i < 3; i++) tints[o + i] = 255 * Math.sqrt(clamp(colour[i]));
      tints[o + 3] = 255 * (((phase % 1) + 1) % 1);
    };
    // Fills one scene; the points it doesn't use drift around it as dust.
    const scene = async (name, fill) => {
      const k = SCENES.indexOf(name), end = (k + 1) * count;
      at = k * count;
      fill();
      while (at < end) {
        const a = R() * TAU, b = Math.acos(2 * R() - 1), r = 1.1 + R() * 1.6;
        put(Math.cos(a) * Math.sin(b) * r, Math.cos(b) * r * 0.8, Math.sin(a) * Math.sin(b) * r, 0.35, [0.55, 0.6, 0.75], R());
      }
      await pause();
    };
    const canvas = (w, h) => { const c = Object.assign(document.createElement("canvas"), { width: w, height: h }); return c.getContext("2d", { willReadFrequently: true }); };
    const pixels = async (src, w, h) => { const i = await picture(src), x = canvas(w, h); if (i) x.drawImage(i, 0, 0, w, h); return x.getImageData(0, 0, w, h).data; };
    const typed = (lines, font, w, h, gap = 0) => {
      const x = canvas(w, h);
      x.font = font; x.textAlign = "center"; x.textBaseline = "middle"; x.fillStyle = "#fff";
      lines.forEach((l, i) => x.fillText(l, w / 2, h / 2 + (i - (lines.length - 1) / 2) * gap));
      return x.getImageData(0, 0, w, h).data;
    };
    // Picks a pixel at random, brighter ones more often.
    const picker = (weights) => {
      const sums = new Float64Array(weights.length);
      let total = 0;
      for (let i = 0; i < weights.length; i++) sums[i] = total += weights[i];
      return () => { const v = R() * total; let a = 0, b = sums.length - 1; while (a < b) { const m = (a + b) >> 1; if (sums[m] < v) a = m + 1; else b = m; } return a; };
    };
    const alpha = (data) => { const w = new Float32Array(data.length / 4); for (let i = 0; i < w.length; i++) w[i] = data[i * 4 + 3]; return w; };

    await Promise.all([document.fonts.load("600 100px Geist"), document.fonts.load("200px 'Mrs Saint Delafield'")]);

    // The portrait, with depth from how far each pixel is from the outline.
    const S = 280, face = await pixels(art.portrait, S, S);
    await scene("portrait", () => {
      const lum = new Float32Array(S * S), weight = new Float32Array(S * S), depth = new Float32Array(S * S);
      let soft = new Float32Array(S * S);
      for (let i = 0; i < S * S; i++) { soft[i] = face[i * 4 + 3] / 255; lum[i] = (soft[i] * (face[i * 4] * 0.3 + face[i * 4 + 1] * 0.59 + face[i * 4 + 2] * 0.11)) / 255; }
      for (let pass = 0; pass < 3; pass++) for (const across of [true, false]) {
        const next = new Float32Array(S * S);
        for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
          let t = 0;
          for (let k = -22; k <= 22; k += 4) { const X = across ? x + k : x, Y = across ? y : y + k; if (X >= 0 && X < S && Y >= 0 && Y < S) t += soft[Y * S + X]; }
          next[y * S + x] = t / 12;
        }
        soft = next;
      }
      for (let y = 1; y < S - 1; y++) for (let x = 1; x < S - 1; x++) {
        const i = y * S + x, edge = Math.abs(lum[i + 1] - lum[i - 1]) + Math.abs(lum[i + S] - lum[i - S]);
        weight[i] = face[i * 4 + 3] > 40 ? 0.035 + lum[i] ** 2.1 * 1.1 + edge * 2.4 : 0;
        depth[i] = Math.sqrt(clamp((soft[i] - 0.3) / 0.7)) * 0.62;
      }
      if (!weight.some(Boolean)) return;
      const pick = picker(weight);
      for (let k = 0; k < count * 0.9; k++) {
        const i = pick(), x = (i % S) + R(), y = ((i / S) | 0) + R(), side = (x / S - 0.5) * 2;
        const own = [0, 1, 2].map((j) => (face[i * 4 + j] / 255) ** 2.2), top = Math.max(...own);
        const colour = blend(own.map((v) => v * (1.25 - 0.25 * top)), side > 0 ? [0.25, 0.5, 1] : [1, 0.42, 0.2], Math.min(0.55, side * side * 1.1));
        put((x / S - 0.5) * 2.05, (0.5 - y / S) * 2.05, depth[i] * 1.1 - 0.35 + (lum[i] - 0.4) * 0.1 + gauss() * 0.006, 0.62 + lum[i] ** 1.6 * 0.75, colour, R());
      }
    });

    // Tributary: a commit graph as a river system. Each lane: colour, reach, where it joins, over how much height, depth.
    await scene("tributary", () => {
      const lanes = [["#ffffff", 0, 0, 0, 0], ["#36a3ff", -0.62, 0.15, 0.62, 0.2], ["#ff4f8b", 0.6, -0.1, 0.7, -0.25], ["#ff9b3d", -0.95, 0.55, 0.5, -0.5], ["#45e0a0", 0.98, 0.42, 0.55, 0.45], ["#a07bff", 0.34, 0.62, 0.34, 0.6], ["#36a3ff", -0.33, -0.45, 0.4, -0.3], ["#ffd84a", 1.25, 0.78, 0.42, -0.1], ["#ff4f8b", -1.25, 0.85, 0.42, 0.3]];
      const trunk = (y) => 0.07 * Math.sin(y * 3.1) + 0.03 * Math.sin(y * 7);
      const spot = ([, x, join, span, z], y) => { const k = smooth(join, join + span, y); return [trunk(y) + x * k * (1 + 0.08 * Math.sin(y * 5 + x * 9)), z * k + 0.06 * Math.sin(y * 4 + x)]; };
      const lengths = lanes.map((l, i) => (i ? 1.25 - l[2] : 3.2)), total = lengths.reduce((a, b) => a + b);
      const commits = [];
      lanes.forEach((l, i) => { const a = i ? l[2] + l[3] * 0.75 : -1.05, n = i ? Math.max(1, Math.round((1.12 - a) * 3)) : 9; for (let k = 0; k < n; k++) commits.push([l, a + ((1.12 - a) * (k + 0.5)) / n]); });
      for (let k = 0; k < count * 0.72; k++) {
        let v = R() * total, i = 0;
        while (v > lengths[i]) v -= lengths[i++];
        const l = lanes[i], y = i ? l[2] + R() * (1.25 - l[2]) : R() * 2.5 - 1.25, [x, z] = spot(l, y);
        const stray = R() < 0.16, r = stray ? 0.09 : 0.006, a = ((R() * 5) | 0) * 1.256 + y * 9, w = i ? 0.024 : 0.036 + 0.02 * clamp(-y);
        put(x + Math.cos(a) * w + gauss() * r, y + gauss() * 0.01, z + Math.sin(a) * w + gauss() * r, stray ? 0.45 : R() < 0.06 ? 1.3 : 0.6, blend(light(l[0]), [1, 1, 1], R() * 0.25), y * 0.8 + i * 0.37);
      }
      for (let k = 0; k < count * 0.15; k++) {
        const [l, y] = commits[k % commits.length], [x, z] = spot(l, y), a = R() * TAU, b = Math.acos(2 * R() - 1), r = 0.04;
        put(x + Math.cos(a) * Math.sin(b) * r, y + Math.cos(b) * r, z + Math.sin(a) * Math.sin(b) * r, 1, blend(light(l[0]), [1, 1, 1], 0.15), y * 0.8);
      }
    });

    // MATHOM: a home seen from above, its rooms and the things in them.
    await scene("mathom", () => {
      const W = 1.05, D = 0.78, H = 0.3, floor = -0.15, cyan = light("#2fd6e8"), white = [0.8, 0.95, 1], amber = light("#ffb648");
      const walls = [[-W, -D, W, -D], [W, -D, W, D], [W, D, -W, D], [-W, D, -W, -D], [-0.25, -D, -0.25, -0.1], [-0.25, 0.15, -0.25, D], [-W, 0.05, -0.55, 0.05], [-0.25, -0.1, 0.1, -0.1], [0.38, -0.1, W, -0.1], [0.4, D, 0.4, 0.25]];
      const lengths = walls.map(([a, b, c, d]) => Math.hypot(c - a, d - b)), total = lengths.reduce((a, b) => a + b);
      for (let k = 0; k < count * 0.5; k++) {
        let v = R() * total, i = 0;
        while (v > lengths[i]) v -= lengths[i++];
        const [a, b, c, d] = walls[i], q = v / lengths[i], e = R(), top = e < 0.42;
        put(a + (c - a) * q, floor + (top ? H : e < 0.6 ? 0 : R() * H) + gauss() * 0.002, b + (d - b) * q, top ? 1.1 : 0.5, blend(cyan, white, top ? 0.55 : 0.1), q + i * 0.13);
      }
      for (let k = 0; k < count * 0.16; k++) put((Math.round((R() * 2 - 1) * 24) / 24) * W, floor, (Math.round((R() * 2 - 1) * 18) / 18) * D, 0.42, cyan, R());
      const things = [[-0.8, -0.5, 0.12, 0.16], [-0.55, -0.3, 0.08, 0.09], [-0.85, 0.4, 0.16, 0.1], [-0.5, 0.55, 0.07, 0.2], [0.05, -0.55, 0.2, 0.09], [0.55, -0.5, 0.1, 0.2], [0.85, -0.35, 0.07, 0.12], [0.05, 0.4, 0.13, 0.13], [0.7, 0.5, 0.18, 0.08], [0.85, 0.2, 0.06, 0.22]];
      things.forEach(([x, z, r, h], j) => {
        for (let k = 0; k < count * 0.022; k++) {
          const f = (R() * 3) | 0, u = R() * 2 - 1, v = R() * 2 - 1, g = R() < 0.5 ? -1 : 1, q = f === 0 ? [u, 1, v] : f === 1 ? [g, v, u] : [u, v, g];
          put(x + q[0] * r * 0.6, floor + (q[1] + 1) * h * 0.5, z + q[2] * r * 0.6, 0.95, blend(amber, [1, 1, 1], f ? 0 : 0.5), j / 10);
        }
      });
      for (let k = 0; k < count * 0.08; k++) { const t = things[k % 10], q = R(); put(t[0] + gauss() * 0.004, floor + t[3] + q * 0.5, t[1] + gauss() * 0.004, 0.7 * (1 - q) + 0.1, amber, q); }
    });

    // Signature: a pen stroke, written in light.
    const inkW = 1100, inkH = 460, ink = typed(["Bogdan Roatis"], "232px 'Mrs Saint Delafield'", inkW, inkH);
    await scene("signature", () => {
      const pick = picker(alpha(ink)), pink = light("#ff5fa8"), gold = light("#ffc46b");
      for (let k = 0; k < count * 0.86; k++) {
        const i = pick(), x = ((i % inkW) + R()) / inkW - 0.5, y = 0.5 - (((i / inkW) | 0) + R()) / inkH, stray = R() < 0.13, r = stray ? 0.05 : 0;
        put(x * 2.6 + gauss() * r, (y * 2.6 * inkH) / inkW + gauss() * r, 0.22 * Math.sin(x * 7) + gauss() * (stray ? 0.12 : 0.014), stray ? 0.5 : 1, blend(pink, gold, clamp(x + 0.5 + gauss() * 0.1)), x + 0.5);
      }
    });

    // stem player: vocals, drums, bass and the rest, as four moving ranges.
    await scene("player", () => {
      const colours = ["#ffe14a", "#ff4a5e", "#4dff9c", "#b48aff"].map(light), rows = 14;
      for (let k = 0; k < count * 0.95; k++) { const b = k & 3, r = (R() * rows) | 0; put((R() * 2 - 1) * 1.15, (1.5 - b) * 0.42, (r / (rows - 1) - 0.5) * 0.7, 0.85, blend(colours[b], [1, 1, 1], R() < 0.12 ? 0.7 : 0.05), (r + 0.5) / rows); }
    });

    // stem projector: the beam and the picture, from a domed disc you hold by its near side, with nine
    // lights in a ring on top and three red buttons on either side of the hand.
    await scene("projector", () => {
      const yellow = light("#ffd45a"), green = light("#53e0b4"), red = light("#ff3b30");
      const wide = 0.56, high = 0.2, lean = 0.42, beam = -1.15, hand = beam + Math.PI, c = Math.cos(lean), t = Math.sin(lean);
      const lamps = Array.from({ length: 9 }, (_, j) => [(j / 9) * TAU + 0.2, 0.57, yellow]);
      for (const side of [-1, 1]) for (const j of [-1, 0, 1]) lamps.push([hand + side * 0.98 + j * 0.24, 0.86, red]);
      const spots = lamps.map(([a, r, own]) => [Math.cos(a) * r * wide, Math.sin(a) * r * wide, own]);
      // How high the disc is at a point: a dome with soft swells, and a bump under every light.
      const top = (x, z) => {
        const r = Math.min(1, Math.hypot(x, z) / wide);
        let y = high * (1 - r ** 2.3) ** 0.6 + 0.013 * Math.cos(x * 17) * Math.cos(z * 16) * (1 - r * r);
        for (const [u, v] of spots) y += 0.032 * Math.exp(-((x - u) ** 2 + (z - v) ** 2) / 0.0022);
        return y;
      };
      const place = (x, y, z, size, colour, phase) => put(x - 0.42, y * c - z * t - 0.47, y * t + z * c, size, colour, phase);
      for (let k = 0; k < count * 0.38; k++) {
        const under = R() < 0.25, r = under ? 1 - R() ** 2 * 0.4 : Math.sqrt(R()), a = R() * TAU, x = Math.cos(a) * r * wide, z = Math.sin(a) * r * wide, e = 0.004;
        const y = under ? -high * 0.75 * (1 - r ** 2.3) ** 0.6 : top(x, z);
        let n = under ? [Math.cos(a) * r, -0.8 * Math.sqrt(1.02 - r * r) - 0.05, Math.sin(a) * r] : [top(x - e, z) - top(x + e, z), 2 * e, top(x, z - e) - top(x, z + e)];
        const long = Math.hypot(...n);
        n = n.map((q) => q / long);
        // Only the side that faces the page, lit from above so its middle stands out, with a bright rim.
        const facing = n[1] * Math.sin(lean + 0.22) + n[2] * Math.cos(lean + 0.22);
        if (facing < 0.02) continue;
        const lit = clamp(n[0] * 0.18 + n[1] * 0.95 + n[2] * 0.1) ** 5, rim = (1 - facing) ** 3;
        let colour = blend([0.3, 0.42, 0.5], green, clamp(0.5 + 0.5 * Math.cos(a - beam))).map((q) => q * (0.12 + lit * 1.25 + rim * 1.4));
        if (!under) for (const [u, v, own] of spots) { const near = Math.exp(-((x - u) ** 2 + (z - v) ** 2) / 0.004) * 0.9; colour = colour.map((q, i) => q + own[i] * near); }
        place(x, y, z, 0.92, colour.map((q) => clamp(q)), a / TAU);
      }
      lamps.forEach(([, , own], j) => {
        const [u, v] = spots[j], ring = own === yellow;
        for (let k = 0; k < count * (ring ? 0.0045 : 0.004); k++) { const q = R() * TAU, r = Math.sqrt(R()) * 0.027, x = u + Math.cos(q) * r, z = v + Math.sin(q) * r; place(x, top(x, z) + 0.004, z, ring ? 1.7 : 1.5, ring ? blend(own, [1, 1, 1], 0.35) : own.map((i) => i * 0.8), j / 9); }
      });
      const from = [Math.cos(beam) * wide * 0.97 - 0.42, -Math.sin(beam) * wide * 0.97 * t - 0.47, Math.sin(beam) * wide * 0.97 * c], to = [0.55, 0.52, -0.9];
      for (let k = 0; k < count * 0.31; k++) { const q = R() ** 0.7, a = R() * TAU, r = Math.sqrt(R()) * q; put(from[0] + (to[0] - from[0]) * q + Math.cos(a) * r * 0.62, from[1] + (to[1] - from[1]) * q + Math.sin(a) * r * 0.46, from[2] + (to[2] - from[2]) * q, 0.6 * (1 - q * 0.45), blend(green, [1, 1, 0.9], 0.5 * (1 - q)), -q); }
      for (let k = 0; k < count * 0.22; k++) {
        const u = R() * 2 - 1, v = R() * 2 - 1, edge = R() < 0.3, side = R() < 0.5, x = edge && side ? Math.sign(u) : u, y = edge && !side ? Math.sign(v) : v, w = 0.5 + 0.5 * Math.sin(x * 3 + y * 4 + 1);
        put(to[0] + x * 0.62, to[1] + y * 0.42, to[2] + 0.02, edge ? 1 : 0.8, blend(blend(green, yellow, w), [1, 0.5, 0.35], clamp(y * 0.5 + 0.1)), w);
      }
    });

    // The apps before STEM: their icons, or a lettered tile for the ones with no store listing.
    const icons = await Promise.all(art.icons.map((i) => (i.src ? pixels(i.src, 64, 64) : typed([i.letters], "600 34px Geist", 64, 64))));
    await scene("icons", () => {
      icons.forEach((d, j) => {
        const lettered = !art.icons[j].src, weight = new Float32Array(4096);
        for (let i = 0; i < 4096; i++) {
          const a = d[i * 4 + 3] / 255, r = Math.hypot(Math.max(0, Math.abs((i % 64) - 31.5) - 20), Math.max(0, Math.abs(((i / 64) | 0) - 31.5) - 20));
          weight[i] = lettered ? a * 1.6 + (r > 10 && r < 11.6 ? 1 : r <= 10 ? 0.06 : 0) : a;
        }
        const pick = picker(weight), own = light(art.icons[j].colour || "#ffffff");
        for (let k = 0; k < ((count * 0.94) / 6 | 0); k++) {
          const i = pick(), x = ((i % 64) + R()) / 64 - 0.5, y = 0.5 - (((i / 64) | 0) + R()) / 64;
          put(((j % 3) - 1) * 0.78 + x * 0.6, 0.39 - ((j / 3) | 0) * 0.78 + y * 0.6, gauss() * 0.012 + 0.05 * Math.sin(j * 2), 0.8, lettered ? own : [0, 1, 2].map((q) => (d[i * 4 + q] / 255) ** 2.2 * 0.9 + 0.012), R());
        }
      });
    });

    // The end: the letters CV over a calm sea of points.
    const cv = typed(["CV"], "600 240px Geist", 400, 260);
    await scene("cv", () => {
      const pick = picker(alpha(cv)), blue = light("#4aa8ff"), pink = light("#ff6fae"), step = 0.075;
      for (let k = 0; k < count * 0.4; k++) { const i = pick(), x = ((i % 400) + R()) / 400 - 0.5, y = 0.5 - (((i / 400) | 0) + R()) / 260; put(x * 1.75, y * 1.14 + 0.16, gauss() * 0.05, 0.9, blend([1, 0.95, 0.85], x > 0 ? pink : blue, 0.3 + Math.abs(x) * 0.9), x + 0.5); }
      for (let k = 0; k < count * 0.6; k++) { const z = 2.2 - R() ** 1.6 * 11, x = Math.round(((R() * 2 - 1) * (1.6 + (2.2 - z) * 0.55)) / step) * step; put(x, -0.62, Math.round(z / step) * step, 0.75, blend(blue, pink, clamp(x * 0.25 + 0.5)), R()); }
    });

    // The two sections open with their names: personal projects in a galaxy, the apps among app tiles.
    // Points smaller than 0.6 belong to the background, which the shader moves on its own.
    const words = (lines, tint, share) => {
      const w = tall ? 900 : 1700, h = tall ? 460 : 260, pick = picker(alpha(typed(lines, `600 ${tall ? 178 : 170}px Geist`, w, h, 185)));
      for (let k = 0; k < count * share; k++) {
        const i = pick(), x = ((i % w) + R()) / w - 0.5, y = 0.5 - (((i / w) | 0) + R()) / h;
        put(x * 2.1, (y * 2.1 * h) / w, gauss() * 0.03, 0.85, blend([1, 0.97, 0.92], tint, clamp(0.12 + Math.abs(x) * 0.9)), x + 0.5);
      }
    };
    await scene("projects", () => {
      const amber = light(AMBER), rose = light("#ff5f9e"), blue = light("#4a7dff");
      words(tall ? ["Personal", "projects"] : ["Personal projects"], amber, 0.56);
      for (let k = 0; k < count * 0.36; k++) {
        const r = R() ** 1.4 * (tall ? 1.15 : 1.55) + 0.22, arm = (k % 3) * (TAU / 3), a = arm + r * 3.1 + gauss() * (0.5 / (0.6 + r)), lift = gauss() * 0.07 * Math.exp(-r);
        put(Math.cos(a) * r, lift, Math.sin(a) * r, R() < 0.03 ? 0.59 : tall ? 0.55 : 0.42, blend(blend(amber, rose, clamp((r - 0.35) / 0.6)), blue, clamp((r - 0.8) / 0.8)), r);
      }
      // One bright world for each project, in its colour.
      [["#36a3ff", 0.95, 0.5], ["#2fe0d0", 1.25, 2.7], ["#ff5fa8", 1.1, 4.6]].forEach(([c, r, a]) => { for (let k = 0; k < count * 0.02; k++) { const u = R() * TAU, v = Math.acos(2 * R() - 1), q = 0.055; put(Math.cos(a) * r + Math.cos(u) * Math.sin(v) * q, Math.cos(v) * q, Math.sin(a) * r + Math.sin(u) * Math.sin(v) * q, 0.59, light(c), 0.5); } });
    });
    await scene("apps", () => {
      words(tall ? ["Apps I’ve", "worked on"] : ["Apps I’ve worked on"], light(CYAN), 0.56);
      const tiles = tall
        ? [[-0.72, 0.98, 0.2, "#4dff9c"], [0.1, 1.12, 0.15, "#ffd45a"], [0.8, 0.86, 0.22, "#5a7dff"], [-0.9, -0.82, 0.22, "#ff5a5e"], [-0.16, -1.02, 0.17, "#5fcfff"], [0.62, -0.88, 0.24, "#b48aff"], [-0.3, 0.76, 0.1, "#ff9a4a"], [1.02, -0.6, 0.09, "#4dff9c"]]
        : [[-1, 0.42, 0.13, "#4dff9c"], [-0.52, 0.5, 0.09, "#ffd45a"], [0.05, 0.44, 0.12, "#5a7dff"], [0.62, 0.5, 0.15, "#ff5a5e"], [1.06, 0.36, 0.09, "#5fcfff"], [-0.78, -0.44, 0.14, "#b48aff"], [-0.1, -0.42, 0.09, "#ff9a4a"], [0.86, -0.44, 0.14, "#4dff9c"]];
      tiles.forEach(([x, y, r, c], j) => {
        const own = light(c), lean = Math.sin(j * 5) * 0.35, depth = -0.3 - (j % 3) * 0.35;
        for (let k = 0; k < (count * 0.4) / tiles.length; k++) {
          // A rounded square: mostly its outline, with a little light inside.
          const a = R() * TAU, edge = (Math.abs(Math.cos(a)) ** 5 + Math.abs(Math.sin(a)) ** 5) ** -0.2, m = R() < 0.7 ? 1 + gauss() * 0.02 : Math.sqrt(R());
          const u = Math.cos(a) * edge * m * r, v = Math.sin(a) * edge * m * r;
          put(x + u * Math.cos(lean) - v * Math.sin(lean), y + u * Math.sin(lean) + v * Math.cos(lean), depth, m > 0.93 ? 0.56 : 0.4, m > 0.93 ? blend(own, [1, 1, 1], 0.2) : own, (j + 0.5) / tiles.length);
        }
      });
    });
    return { spots, tints };
  }

  // ---------------------------------------------------------------- the shaders

  const HEAD = "#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;\n";
  const POINTS = `
uniform sampler2D uSpots, uTints;
uniform float uTime, uMix, uHeight, uAspect, uHover, uRows, uSize;
uniform int uFrom, uTo;
uniform vec2 uPointer, uTurnA, uTurnB;   // turn: around x, around y
uniform vec4 uFitA, uFitB;               // fit: x, y, scale, brightness
out vec3 vColour;
out float vSize;

float hash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
vec3 flow(vec3 p) {
  return vec3(sin(p.y * 2.1 + uTime * .5) + cos(p.z * 1.7), sin(p.z * 2.3 + uTime * .4) + cos(p.x * 1.9), sin(p.x * 2.2 - uTime * .45) + cos(p.y * 1.6)) * .5;
}
vec3 turn(vec3 p, vec2 r) {
  float c = cos(r.y), s = sin(r.y); p.xz = mat2(c, -s, s, c) * p.xz;
  c = cos(r.x); s = sin(r.x); p.yz = mat2(c, s, -s, c) * p.yz;
  return p;
}
// One point of a scene, with the scene's own movement.
vec4 point(int k, ivec2 id, out vec3 colour) {
  ivec2 at = ivec2(id.x, id.y + k * int(uRows));
  vec4 p = texelFetch(uSpots, at, 0), c = texelFetch(uTints, at, 0);
  c.rgb *= c.rgb;
  float phase = c.a, g;
  if (k == 1) {                                            // light runs down the branches
    g = fract(phase * 1.5 + uTime * .22); c.rgb *= .55 + 3.2 * pow(g, 10.); p.w *= 1. + 1.1 * pow(g, 14.);
  } else if (k == 2) {                                     // and around the walls
    g = fract(phase - uTime * .18); c.rgb *= .8 + 1.4 * pow(g, 8.);
  } else if (k == 3) {                                     // the pen writes
    g = fract(phase * .72 - uTime * .16); c.rgb *= .75 + 3.5 * pow(1. - abs(g * 2. - 1.), 18.); p.y += .02 * sin(phase * 9. - uTime * 1.3);
  } else if (k == 4) {                                     // vocals, drums, bass, other
    float band = floor(1.5 - p.y / .42 + .5), x = p.x, a;
    if (band < .5) a = sin(x * 7. + uTime * 1.7) * sin(x * 3.1 - uTime * .8) * .5 + .2 * sin(x * 17. + uTime * 2.3);
    else if (band < 1.5) { g = fract(x * 2.3 - uTime * .55); a = exp(-g * 9.) * 1.5 * cos(g * 50.) + .25 * exp(-fract(x * 4.6 - uTime * 1.1) * 14.); }
    else if (band < 2.5) a = sin(x * 4.2 - uTime * 1.2) * .95;
    else a = (abs(fract(x * 2.6 + uTime * .35) - .5) * 4. - 1.) * .55 * (.6 + .4 * sin(x * 2. + uTime));
    a *= (.5 + .5 * cos((phase - .5) * 6.283)) * (1. - x * x * .55);
    p.y += a * .3; c.rgb *= .45 + 1.5 * abs(a); p.w *= .75 + .7 * abs(a);
  } else if (k == 5) {                                     // dust in the beam, and the ring of lights
    if (p.w < .65 && p.z < -.02) { g = fract(phase + uTime * .12); c.rgb *= .55 + pow(g, 6.); p.xyz += .012 * flow(p.xyz * 6.); }
    if (p.w > 1.6) { g = fract(phase - uTime * .35); c.rgb *= .5 + 1.8 * pow(g, 4.); }
  } else if (k == 7 && p.y < -.6) {                        // the sea
    float w = sin(p.x * 1.6 + uTime * .9) * .5 + sin(p.z * 1.9 - uTime * 1.1 + p.x * .7) * .5, crest = smoothstep(.1, 1., w);
    p.y += w * .1; c.rgb *= .35 + .9 * crest; p.w *= .8 + .6 * crest;
  } else if (k >= 8) {                                     // a section's name, and what's behind it
    if (p.w >= .6) { g = fract(phase * .6 - uTime * .14); c.rgb *= .8 + 2. * pow(1. - abs(g * 2. - 1.), 20.); }
    else if (k == 8) { float a = uTime * .07; p.xz = mat2(cos(a), sin(a), -sin(a), cos(a)) * p.xz; p.yz = mat2(.62, .785, -.785, .62) * p.yz; p.z -= .75; c.rgb *= .8; }
    else { p.y += .05 * sin(uTime * .7 + phase * 40.); p.x += .035 * cos(uTime * .5 + phase * 23.); }
  }
  colour = c.rgb;
  return p;
}
void main() {
  ivec2 id = ivec2(gl_VertexID % ${COLS}, gl_VertexID / ${COLS});
  float n = float(gl_VertexID), r = hash(n), r2 = hash(n + .37);
  vec3 ca, cb;
  vec4 a = point(uFrom, id, ca), b = a; cb = ca;
  if (uMix > 0.) b = point(uTo, id, cb);
  a.xyz = turn(a.xyz, uTurnA) * uFitA.z; b.xyz = turn(b.xyz, uTurnB) * uFitB.z;
  // Points leave one by one, swirl through the middle and settle in the next scene.
  float k = clamp(uMix * 1.75 - r * .75, 0., 1.); k = k * k * (3. - 2. * k);
  float away = sin(k * 3.14159);
  vec3 p = mix(a.xyz, b.xyz, k);
  p += flow(p * 1.5 + r2 * 2.) * away * (.35 + .5 * r2); p.z += away * (r2 - .35) * 1.6;
  p += flow(p * 3. + r * 6.) * .006;
  vec3 colour = mix(ca, cb, k) * mix(uFitA.w, uFitB.w, k);
  float near = 4. / max(.25, 4. - p.z);
  vec2 at = vec2(p.x * near / uAspect, p.y * near) + mix(uFitA.xy, uFitB.xy, k);
  // Around the pointer the points grow and stir.
  vec2 v = (at - uPointer) * vec2(uAspect, 1.);
  float g = exp(-dot(v, v) / .016) * uHover;
  at += flow(p * 5. + r * 9.).xy * g * .016 / vec2(uAspect, 1.);
  // Points out of focus draw larger and fainter.
  float blur = max(0., abs(p.z - .1) * near - .45), size = uSize * mix(a.w, b.w, k) * (.55 + .9 * r2 * r2) * near * (1. + g * 1.5), drawn = size + blur * uHeight * .012;
  float dim = size * size / (drawn * drawn) * min(1., drawn * drawn / 1.44);
  gl_Position = vec4(at, 0, 1);
  gl_PointSize = clamp(drawn, 1.2, uHeight * .09);
  vColour = colour * dim / (1. + g * 2.6) * (1. + g * .4) * (1. + away * .5);
  vSize = gl_PointSize;
}`;
  const POINT = `
in vec3 vColour; in float vSize; out vec4 o;
void main() { float d = length(gl_PointCoord - .5) * 2., e = max(.18, 2.2 / vSize); o = vec4(vColour * (1. - smoothstep(1. - e * 1.3, 1., d)), 1); }`;
  const WHOLE = "out vec2 uv; void main() { vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.); uv = p * .5 + .5; gl_Position = vec4(p, 0, 1); }";
  const SHRINK = `
in vec2 uv; out vec4 o; uniform sampler2D uImage; uniform vec2 uPixel;
void main() { o = (texture(uImage, uv) * 4. + texture(uImage, uv + uPixel) + texture(uImage, uv - uPixel) + texture(uImage, uv + uPixel * vec2(1, -1)) + texture(uImage, uv + uPixel * vec2(-1, 1))) / 8.; }`;
  const SPREAD = `
in vec2 uv; out vec4 o; uniform sampler2D uImage; uniform vec2 uPixel;
vec4 s(float x, float y) { return texture(uImage, uv + uPixel * vec2(x, y)); }
void main() { o = (s(-2., 0.) + s(2., 0.) + s(0., 2.) + s(0., -2.) + 2. * (s(1., 1.) + s(-1., 1.) + s(1., -1.) + s(-1., -1.))) / 12.; }`;
  const FINISH = `
in vec2 uv; out vec4 o; uniform sampler2D uImage, uGlow; uniform float uTime;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec3 c = texture(uImage, uv).rgb * 1.25 + texture(uGlow, uv).rgb * .27;
  c *= c / (c + .03);                                      // keeps the black between the points black
  float top = max(max(c.r, c.g), c.b) + 1e-4;
  c = mix(c / top * (1. - exp(-top * 1.3)), 1. - exp(-c * 1.3), .4);
  o = vec4(pow(c, vec3(1. / 2.2)) + (hash(gl_FragCoord.xy + fract(uTime) * 61.) - .5) * .018, 1);
}`;

  // Each scene's half width and height, its resting turn (x, y), how far it sways and its brightness.
  const POSES = {
    portrait: { w: 1, h: 1, x: 0, y: 0, sway: 0.34, lit: 0.8 },
    projects: { w: 1.08, h: 0.74, x: 0, y: 0, sway: 0.16, centred: true },
    tributary: { w: 1.2, h: 1.22, x: -0.12, y: 0.1, sway: 0.5, lit: 0.85 },
    mathom: { w: 1.2, h: 0.82, x: 0.62, y: 0.6, sway: 0, spin: 0.16 },
    signature: { w: 1.25, h: 0.45, x: 0.08, y: 0, sway: 0.3 },
    apps: { w: 1.08, h: 1.12, x: 0, y: 0, sway: 0.2, centred: true },
    player: { w: 1.2, h: 0.86, x: 0.34, y: -0.35, sway: 0.22 },
    projector: { w: 1.14, h: 0.98, x: 0.22, y: 0.1, sway: 0.24 },
    icons: { w: 1.1, h: 0.72, x: 0, y: 0, sway: 0.42 },
    cv: { w: 1, h: 0.9, x: 0, y: 0, sway: 0.12, sea: true },
  };

  // ---------------------------------------------------------------- drawing

  // Returns null where the browser can't draw it; the page then keeps its still picture.
  async function create(canvas, view, order, art) {
    const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, powerPreference: "high-performance" });
    if (!gl || !(gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float"))) return null;

    const program = (vertex, fragment) => {
      const p = gl.createProgram();
      for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
        const s = gl.createShader(type);
        gl.shaderSource(s, HEAD + source); gl.compileShader(s); gl.attachShader(p, s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      }
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      const uniforms = [];
      for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const { name, type } = gl.getActiveUniform(p, i); uniforms.push([name, type, gl.getUniformLocation(p, name)]); }
      return (values) => {
        gl.useProgram(p);
        let unit = 0;
        for (const [name, type, at] of uniforms) {
          const v = values[name];
          if (type === gl.SAMPLER_2D) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v.texture); gl.uniform1i(at, unit++); }
          else if (type === gl.INT) gl.uniform1i(at, v);
          else if (type === gl.FLOAT) gl.uniform1f(at, v);
          else if (type === gl.FLOAT_VEC2) gl.uniform2fv(at, v);
          else gl.uniform4fv(at, v);
        }
      };
    };
    const texture = (w, h, [inside, type], data, filter) => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, inside, w, h, 0, gl.RGBA, type, data);
      for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, name, value);
      return { texture: t, w, h };
    };
    const target = (w, h) => {
      const t = texture(w, h, [gl.RGBA16F, gl.HALF_FLOAT], null, gl.LINEAR);
      t.buffer = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.buffer);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.texture, 0);
      return t;
    };
    const into = (t) => { gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.buffer : null); gl.viewport(0, 0, t ? t.w : canvas.width, t ? t.h : canvas.height); };
    const whole = () => gl.drawArrays(gl.TRIANGLES, 0, 3);

    const rows = view.width < 800 ? 176 : 224, count = COLS * rows;
    const { spots, tints } = await build(count, view.tall, art);
    const where = texture(COLS, rows * SCENES.length, [gl.RGBA32F, gl.FLOAT], spots, gl.NEAREST);
    const tint = texture(COLS, rows * SCENES.length, [gl.RGBA8, gl.UNSIGNED_BYTE], tints, gl.NEAREST);
    const points = program(POINTS, POINT), shrink = program(WHOLE, SHRINK), spread = program(WHOLE, SPREAD), finish = program(WHOLE, FINISH);
    gl.bindVertexArray(gl.createVertexArray());
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.clearColor(0, 0, 0, 1);
    let scene, glow = [];

    // Where a chapter's scene sits: above the words on a phone, beside them on a wide screen.
    const fit = (chapter) => {
      const q = POSES[order[chapter]], aspect = view.width / view.height, lit = q.lit || (q.centred && view.tall ? 1.5 : 1);
      if (!view.tall) {
        if (q.sea) return [0.3, 0.12, 0.82, lit];
        return [q.centred ? 0 : 0.37, q.centred ? 0.12 : 0.02, Math.min((aspect * (q.centred ? 0.84 : 0.56)) / q.w, 0.78 / (q.centred ? 0.6 : q.h)), lit];
      }
      const top = view.top / view.height, free = view.free[chapter] / view.height;
      if (q.sea) return [0, 0.3, Math.min(aspect * 0.98, 0.8), lit];
      return [0, clamp(1 - top - free, 0.24, 0.62), Math.min((aspect * 0.9) / q.w, Math.min(0.5, (free - top) * 0.94) / q.h), lit];
    };
    const turn = (chapter) => {
      const q = POSES[order[chapter]], x = (view.x / view.width - 0.5) * view.hover, y = (view.y / view.height - 0.5) * view.hover;
      return [q.x + y * 0.35 + 0.05 * Math.sin(view.time * 0.37), q.y + (q.spin || 0) * view.time + q.sway * Math.sin(view.time * 0.42) + x * 0.7];
    };

    return {
      resize() {
        for (const t of [scene, ...glow]) if (t) { gl.deleteTexture(t.texture); gl.deleteFramebuffer(t.buffer); }
        scene = target(canvas.width, canvas.height);
        glow = Array.from({ length: 6 }, (_, i) => target(Math.max(2, canvas.width >> (i + 1)), Math.max(2, canvas.height >> (i + 1))));
      },
      draw() {
        const last = order.length - 1, a = Math.min(last, Math.floor(view.position)), b = Math.min(last, a + 1);
        into(scene); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND);
        points({
          uSpots: where, uTints: tint, uTime: view.time, uMix: view.position - a, uHeight: canvas.height, uAspect: view.width / view.height, uHover: view.hover, uRows: rows,
          uSize: view.ratio * (view.tall ? clamp(view.width / 300, 1.3, 2.2) : 2.2) * Math.sqrt(view.height / 850), uFrom: SCENES.indexOf(order[a]), uTo: SCENES.indexOf(order[b]),
          uPointer: [(view.x / view.width) * 2 - 1, 1 - (view.y / view.height) * 2], uFitA: fit(a), uFitB: fit(b), uTurnA: turn(a), uTurnB: turn(b),
        });
        gl.drawArrays(gl.POINTS, 0, count);
        // The glow: ever smaller, softer copies, added back together.
        gl.disable(gl.BLEND);
        glow.forEach((t, i) => { const from = i ? glow[i - 1] : scene; into(t); shrink({ uImage: from, uPixel: [1 / from.w, 1 / from.h] }); whole(); });
        gl.enable(gl.BLEND);
        for (let i = glow.length - 1; i; i--) { into(glow[i - 1]); spread({ uImage: glow[i], uPixel: [0.7 / glow[i].w, 0.7 / glow[i].h] }); whole(); }
        gl.disable(gl.BLEND);
        into(null); finish({ uImage: scene, uGlow: glow[0], uTime: view.time }); whole();
      },
    };
  }

  return { create };
})();
