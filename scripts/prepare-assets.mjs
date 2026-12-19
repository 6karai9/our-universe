import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const REF_UNIVERSE = process.argv[2] || process.env.REF_UNIVERSE;
const REF_WELCOME = process.argv[3] || process.env.REF_WELCOME;

if (!REF_UNIVERSE || !REF_WELCOME) {
  console.error(
    'Usage: node scripts/prepare-assets.mjs <universe-reference-image> <welcome-reference-image>',
  );
  process.exit(1);
}

const ENV_DIR = path.resolve('public/images/env');
const MEMORIES_DIR = path.resolve('public/images/memories');

fs.mkdirSync(ENV_DIR, { recursive: true });
fs.mkdirSync(MEMORIES_DIR, { recursive: true });

function solveLevel(rgba, width, height, mask, initRgb, iterations) {
  const cur = new Float32Array(initRgb);
  const tmp = new Float32Array(initRgb.length);
  for (let iter = 0; iter < iterations; iter++) {
    tmp.set(cur);
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const idx = y * width + x;
        if (mask[idx] < 0.02) continue;
        const p = idx * 3;
        const pl = p - 3;
        const pr = p + 3;
        const pt = p - width * 3;
        const pb = p + width * 3;
        const ptl = pt - 3;
        const ptr = pt + 3;
        const pbl = pb - 3;
        const pbr = pb + 3;

        for (let c = 0; c < 3; c++) {
          const avg =
            (tmp[pl + c] + tmp[pr + c] + tmp[pt + c] + tmp[pb + c]) * 0.2 +
            (tmp[ptl + c] + tmp[ptr + c] + tmp[pbl + c] + tmp[pbr + c]) * 0.05;
          cur[p + c] = avg;
        }
      }
    }
    for (let i = 0; i < width * height; i++) {
      if (mask[i] < 0.02) {
        cur[i * 3] = rgba[i * 4];
        cur[i * 3 + 1] = rgba[i * 4 + 1];
        cur[i * 3 + 2] = rgba[i * 4 + 2];
      }
    }
  }
  return cur;
}

function pyramidInpaint(rgba, width, height, mask) {
  const levels = [];
  let w = width;
  let h = height;
  let curRgba = new Float32Array(rgba.length);
  for (let i = 0; i < rgba.length; i++) curRgba[i] = rgba[i];
  let curMask = new Float32Array(mask);

  levels.push({ w, h, rgba: curRgba, mask: curMask });

  while (w > 40 && h > 24) {
    const nw = Math.max(1, Math.floor(w / 2));
    const nh = Math.max(1, Math.floor(h / 2));
    const nextRgba = new Float32Array(nw * nh * 4);
    const nextMask = new Float32Array(nw * nh);

    for (let y = 0; y < nh; y++) {
      for (let x = 0; x < nw; x++) {
        let r = 0, g = 0, b = 0, validW = 0, mSum = 0;
        for (let dy = 0; dy < 2; dy++) {
          for (let dx = 0; dx < 2; dx++) {
            const sx = Math.min(w - 1, x * 2 + dx);
            const sy = Math.min(h - 1, y * 2 + dy);
            const si = sy * w + sx;
            const m = curMask[si];
            mSum += m;
            const weight = 1 - m;
            if (weight > 0.05) {
              r += curRgba[si * 4] * weight;
              g += curRgba[si * 4 + 1] * weight;
              b += curRgba[si * 4 + 2] * weight;
              validW += weight;
            }
          }
        }
        const ni = y * nw + x;
        if (validW > 0.05) {
          nextRgba[ni * 4] = r / validW;
          nextRgba[ni * 4 + 1] = g / validW;
          nextRgba[ni * 4 + 2] = b / validW;
          nextMask[ni] = mSum * 0.25 > 0.85 ? 1 : 0;
        } else {
          nextMask[ni] = 1;
        }
        nextRgba[ni * 4 + 3] = 255;
      }
    }

    levels.push({ w: nw, h: nh, rgba: nextRgba, mask: nextMask });
    w = nw;
    h = nh;
    curRgba = nextRgba;
    curMask = nextMask;
  }

  const last = levels[levels.length - 1];
  let solvedRgb = new Float32Array(last.w * last.h * 3);
  for (let i = 0; i < last.w * last.h; i++) {
    solvedRgb[i * 3] = last.rgba[i * 4];
    solvedRgb[i * 3 + 1] = last.rgba[i * 4 + 1];
    solvedRgb[i * 3 + 2] = last.rgba[i * 4 + 2];
  }
  solvedRgb = solveLevel(last.rgba, last.w, last.h, last.mask, solvedRgb, 120);

  for (let l = levels.length - 2; l >= 0; l--) {
    const prev = levels[l + 1];
    const curr = levels[l];
    const upRgb = new Float32Array(curr.w * curr.h * 3);

    for (let y = 0; y < curr.h; y++) {
      for (let x = 0; x < curr.w; x++) {
        const idx = y * curr.w + x;
        if (curr.mask[idx] < 0.02) {
          upRgb[idx * 3] = curr.rgba[idx * 4];
          upRgb[idx * 3 + 1] = curr.rgba[idx * 4 + 1];
          upRgb[idx * 3 + 2] = curr.rgba[idx * 4 + 2];
        } else {
          const fx = (x / curr.w) * prev.w;
          const fy = (y / curr.h) * prev.h;
          const x0 = Math.min(prev.w - 1, Math.floor(fx));
          const y0 = Math.min(prev.h - 1, Math.floor(fy));
          const x1 = Math.min(prev.w - 1, x0 + 1);
          const y1 = Math.min(prev.h - 1, y0 + 1);
          const tx = fx - x0;
          const ty = fy - y0;

          for (let c = 0; c < 3; c++) {
            const c00 = solvedRgb[(y0 * prev.w + x0) * 3 + c];
            const c10 = solvedRgb[(y0 * prev.w + x1) * 3 + c];
            const c01 = solvedRgb[(y1 * prev.w + x0) * 3 + c];
            const c11 = solvedRgb[(y1 * prev.w + x1) * 3 + c];
            const top = c00 * (1 - tx) + c10 * tx;
            const bot = c01 * (1 - tx) + c11 * tx;
            upRgb[idx * 3 + c] = top * (1 - ty) + bot * ty;
          }
        }
      }
    }

    const iters = l === 0 ? 28 : 40;
    solvedRgb = solveLevel(curr.rgba, curr.w, curr.h, curr.mask, upRgb, iters);
  }

  const result = Buffer.from(rgba);
  for (let i = 0; i < width * height; i++) {
    const m = mask[i];
    if (m <= 0) continue;
    const p = i * 4;
    const g = (((Math.sin(i * 12.9898 + 78.233) * 43758.5453) % 1) - 0.5) * 3.0;
    result[p] = Math.max(0, Math.min(255, Math.round(rgba[p] * (1 - m) + (solvedRgb[i * 3] + g) * m)));
    result[p + 1] = Math.max(0, Math.min(255, Math.round(rgba[p + 1] * (1 - m) + (solvedRgb[i * 3 + 1] + g) * m)));
    result[p + 2] = Math.max(0, Math.min(255, Math.round(rgba[p + 2] * (1 - m) + (solvedRgb[i * 3 + 2] + g) * m)));
    result[p + 3] = 255;
  }
  return result;
}

function addRectMask(mask, width, height, x0, y0, x1, y1, feather = 12) {
  const rx0 = Math.max(0, Math.floor(x0 - feather));
  const ry0 = Math.max(0, Math.floor(y0 - feather));
  const rx1 = Math.min(width - 1, Math.ceil(x1 + feather));
  const ry1 = Math.min(height - 1, Math.ceil(y1 + feather));
  for (let y = ry0; y <= ry1; y++) {
    for (let x = rx0; x <= rx1; x++) {
      const dx = x < x0 ? x0 - x : x > x1 ? x - x1 : 0;
      const dy = y < y0 ? y0 - y : y > y1 ? y - y1 : 0;
      const d = Math.hypot(dx, dy);
      if (d <= feather) {
        const w = d === 0 ? 1 : 0.5 + 0.5 * Math.cos((Math.PI * d) / feather);
        const idx = y * width + x;
        if (w > mask[idx]) mask[idx] = w;
      }
    }
  }
}

function addCircleMask(mask, width, height, cx, cy, r, feather = 14) {
  const rx0 = Math.max(0, Math.floor(cx - r - feather));
  const ry0 = Math.max(0, Math.floor(cy - r - feather));
  const rx1 = Math.min(width - 1, Math.ceil(cx + r + feather));
  const ry1 = Math.min(height - 1, Math.ceil(cy + r + feather));
  for (let y = ry0; y <= ry1; y++) {
    for (let x = rx0; x <= rx1; x++) {
      const d = Math.hypot(x - cx, y - cy);
      if (d <= r + feather) {
        const w = d <= r ? 1 : 0.5 + 0.5 * Math.cos((Math.PI * (d - r)) / feather);
        const idx = y * width + x;
        if (w > mask[idx]) mask[idx] = w;
      }
    }
  }
}

function addEllipseRingMask(mask, width, height, cx, cy, rx, ry, angleDeg, thickness = 26) {
  const rad = (angleDeg * Math.PI) / 180;
  const cosA = Math.cos(rad);
  const sinA = Math.sin(rad);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const lx = dx * cosA + dy * sinA;
      const ly = -dx * sinA + dy * cosA;
      const normD = Math.hypot(lx / rx, ly / ry);
      const pixelDist = Math.abs(normD - 1) * Math.min(rx, ry);
      if (pixelDist < thickness) {
        const w = pixelDist < thickness * 0.5 ? 1 : 1 - (pixelDist - thickness * 0.5) / (thickness * 0.5);
        const idx = y * width + x;
        if (w > mask[idx]) mask[idx] = w;
      }
    }
  }
}

async function prepareWelcomePlate() {
  const { data, info } = await sharp(REF_WELCOME).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const mask = new Float32Array(width * height);

  addCircleMask(mask, width, height, 800, 355, 138, 26);
  addEllipseRingMask(mask, width, height, 818, 314, 396, 114, -15.5, 48);
  addCircleMask(mask, width, height, 608, 398, 26, 12);
  addCircleMask(mask, width, height, 594, 495, 28, 12);
  addCircleMask(mask, width, height, 1125, 535, 36, 12);
  addCircleMask(mask, width, height, 1390, 328, 26, 12);
  addCircleMask(mask, width, height, 1192, 435, 22, 12);
  addCircleMask(mask, width, height, 940, 228, 32, 14);
  addCircleMask(mask, width, height, 645, 325, 26, 12);
  addRectMask(mask, width, height, 706, 462, 894, 616, 18);

  const cleaned = pyramidInpaint(data, width, height, mask);

  await sharp(cleaned, { raw: { width, height, channels: 4 } })
    .webp({ quality: 92 })
    .toFile(path.join(ENV_DIR, 'welcome-waves.webp'));
  console.log('Generated clean welcome-waves.webp');
}

async function prepareUniversePlate() {
  const { data, info } = await sharp(REF_UNIVERSE).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const mask = new Float32Array(width * height);

  addRectMask(mask, width, height, 945, 168, 1222, 442, 18);

  const bakedStars = [
    [125, 155, 32],
    [540, 92, 48],
    [606, 238, 44],
    [292, 336, 84],
    [542, 442, 44],
    [555, 488, 38],
    [728, 392, 48],
    [728, 426, 52],
    [742, 166, 26],
    [872, 368, 42],
    [912, 156, 92],
    [1138, 160, 34],
    [1182, 490, 30],
    [1326, 396, 68],
    [1404, 185, 50],
    [1492, 336, 52],
  ];
  for (const [cx, cy, r] of bakedStars) {
    addCircleMask(mask, width, height, cx, cy, r, 18);
  }

  addRectMask(mask, width, height, 22, 306, 74, 560, 14);
  addRectMask(mask, width, height, 1475, 22, 1575, 76, 12);
  addRectMask(mask, width, height, 775, 822, 825, 876, 12);
  addRectMask(mask, width, height, 680, 175, 855, 360, 14);
  addRectMask(mask, width, height, 200, 360, 445, 445, 14);

  const cleaned = pyramidInpaint(data, width, height, mask);

  await sharp(cleaned, { raw: { width, height, channels: 4 } })
    .webp({ quality: 92 })
    .toFile(path.join(ENV_DIR, 'universe-plate.webp'));
  console.log('Generated clean universe-plate.webp');
}

async function prepareCleanPortrait() {
  await sharp(REF_UNIVERSE)
    .extract({ left: 978, top: 220, width: 184, height: 184 })
    .resize(640, 640, { fit: 'cover' })
    .jpeg({ quality: 92 })
    .toFile(path.join(MEMORIES_DIR, '01-golden-hour.jpg'));
  console.log('Generated clean 01-golden-hour.jpg');
}

await prepareWelcomePlate();
await prepareUniversePlate();
await prepareCleanPortrait();
console.log('Refined plates ready.');
