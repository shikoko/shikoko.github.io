// Makes assets/work/portrait-dots.webp, the halftone portrait on the home page,
// from assets/work/portrait.webp: the photo cut out to the figure, with a
// transparent background. Each dot of a square grid is as large as the photo
// is bright under it, and white, so the page can show it light on dark or,
// with a CSS filter, dark on light.
//
// Run it with `node tools/portrait-dots.cjs` after changing the portrait.

const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const source = path.join(root, "assets/work/portrait.webp");
const target = path.join(root, "assets/work/portrait-dots.webp");

const SIZE = 1120; // pixels across the halftone
const STEP = 18; // pixels between dot centres
const CURVE = 1.5; // deepens the mid-tones, so shadows break up into small dots
const SHARPEN = 1.8; // unsharp mask, so the eyes and mouth stay readable in dots

async function main() {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const photo = "data:image/webp;base64," + fs.readFileSync(source).toString("base64");
    const encoded = await page.evaluate(async ({ photo, SIZE, STEP, CURVE, SHARPEN }) => {
      const img = new Image();
      img.src = photo;
      await img.decode();
      const src = new OffscreenCanvas(SIZE, SIZE).getContext("2d", { willReadFrequently: true });
      src.drawImage(img, 0, 0, SIZE, SIZE);
      const { data } = src.getImageData(0, 0, SIZE, SIZE);
      const soft = new OffscreenCanvas(SIZE, SIZE).getContext("2d", { willReadFrequently: true });
      soft.filter = `blur(${STEP / 2}px)`;
      soft.drawImage(img, 0, 0, SIZE, SIZE);
      const blurred = soft.getImageData(0, 0, SIZE, SIZE).data;
      const luma = (d, i) => (0.2126 * d[i * 4] + 0.7152 * d[i * 4 + 1] + 0.0722 * d[i * 4 + 2]) / 255;

      // Sharpen, then stretch the figure's own range of brightness to 0–1, ignoring the
      // darkest and brightest 2%.
      const lum = new Float32Array(SIZE * SIZE), seen = [];
      for (let i = 0; i < SIZE * SIZE; i++) {
        lum[i] = luma(data, i) + SHARPEN * (luma(data, i) - luma(blurred, i));
        if (data[i * 4 + 3] > 128 && i % 7 === 0) seen.push(lum[i]);
      }
      seen.sort((a, b) => a - b);
      const lo = seen[Math.floor(seen.length * 0.02)], hi = seen[Math.floor(seen.length * 0.98)];

      const out = new OffscreenCanvas(SIZE, SIZE), ctx = out.getContext("2d");
      for (let y = STEP / 2; y < SIZE; y += STEP) {
        for (let x = STEP / 2; x < SIZE; x += STEP) {
          let sum = 0, cover = 0, n = 0;
          for (let dy = -STEP / 2; dy < STEP / 2; dy++) {
            for (let dx = -STEP / 2; dx < STEP / 2; dx++) {
              const px = Math.floor(x + dx), py = Math.floor(y + dy);
              if (px < 0 || py < 0 || px >= SIZE || py >= SIZE) continue;
              const i = py * SIZE + px, a = data[i * 4 + 3] / 255;
              sum += Math.min(1, Math.max(0, (lum[i] - lo) / (hi - lo))) * a;
              cover += a;
              n++;
            }
          }
          if (cover / n < 0.35) continue;
          const tone = Math.pow(sum / cover, CURVE);
          const r = (STEP / 2) * 1.04 * Math.sqrt(tone);
          if (r < 1) continue;
          ctx.fillStyle = "#fff";
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      const blob = await out.convertToBlob({ type: "image/webp", quality: 1 });
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let s = "";
      for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
      return btoa(s);
    }, { photo, SIZE, STEP, CURVE, SHARPEN });
    fs.writeFileSync(target, Buffer.from(encoded, "base64"));
    console.log(`${path.relative(root, target)}  ${Math.ceil(fs.statSync(target).size / 1024)} KB`);
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
