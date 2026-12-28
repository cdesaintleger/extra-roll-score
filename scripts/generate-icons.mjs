import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const publicDir = path.join(rootDir, 'public');

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (width * 4 + 1);
    raw[rowStart] = 0;
    rgba.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0))
  ]);
}

function lerp(a, b, t) {
  return a + (b - a) * Math.max(0, Math.min(1, t));
}

function blend(dst, idx, r, g, b, a) {
  const alpha = Math.max(0, Math.min(1, a));
  if (alpha <= 0) return;
  const inv = 1 - alpha;
  dst[idx] = Math.round(r * alpha + dst[idx] * inv);
  dst[idx + 1] = Math.round(g * alpha + dst[idx + 1] * inv);
  dst[idx + 2] = Math.round(b * alpha + dst[idx + 2] * inv);
  dst[idx + 3] = 255;
}

function renderExtraRollIcon(size, { maskable = false } = {}) {
  const rgba = Buffer.alloc(size * size * 4);
  const cx = size / 2;
  const cy = size / 2;
  const scale = maskable ? 0.78 : 0.94;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const nx = (x - cx) / (size / 2);
      const ny = (y - cy) / (size / 2);
      const dist = Math.hypot(nx, ny * 0.95);

      // Sunny egg-yolk radial background
      const bgR = Math.round(lerp(255, 242, dist));
      const bgG = Math.round(lerp(228, 169, dist));
      const bgB = Math.round(lerp(122, 0, dist));
      rgba[idx] = bgR;
      rgba[idx + 1] = bgG;
      rgba[idx + 2] = bgB;
      rgba[idx + 3] = 255;

      // Subtle sunburst rays
      const angle = Math.atan2(ny, nx);
      const ray = Math.sin(angle * 8);
      if (ray > 0.55) {
        blend(rgba, idx, 255, 255, 255, 0.14);
      }

      // Scaled coordinates for main emblem
      const sx = nx / scale;
      const sy = ny / scale;

      // Golden egg equation: slightly narrower top, rounder bottom
      const ex = sx / (0.43 * (1 + 0.16 * sy));
      const ey = (sy + 0.04) / 0.58;
      const eggR = Math.hypot(ex, ey);

      // Egg shadow
      const shDist = Math.hypot(sx / 0.42, (sy - 0.56) / 0.09);
      if (shDist < 1) {
        blend(rgba, idx, 36, 28, 21, 0.2 * (1 - shDist));
      }

      // Egg outline + golden gradient fill
      if (eggR <= 1.11) {
        const edgeAlpha = Math.min(1, (1.11 - eggR) * (size * 0.06));
        if (eggR >= 0.97) {
          blend(rgba, idx, 36, 28, 21, edgeAlpha);
        } else {
          const t = (sx * 0.45 + sy * 0.55 + 0.65) / 1.3;
          const gr = Math.round(lerp(255, 224, t));
          const gg = Math.round(lerp(240, 134, t));
          const gb = Math.round(lerp(150, 8, t));
          blend(rgba, idx, gr, gg, gb, 1);

          // Glossy highlight arc on upper left
          const hx = (sx + 0.19) / 0.12;
          const hy = (sy + 0.18) / 0.24;
          const hDist = Math.hypot(hx, hy);
          if (hDist < 1) {
            blend(rgba, idx, 255, 253, 245, 0.62 * (1 - hDist * hDist));
          }
        }
      }

      // Red pill badge at bottom
      const bx = sx;
      const by = sy - 0.48;
      const pillW = 0.34;
      const pillH = 0.145;
      const clampedX = Math.max(-pillW, Math.min(pillW, bx));
      const pillDist = Math.hypot(bx - clampedX, by) / pillH;
      if (pillDist <= 1.25) {
        const pAlpha = Math.min(1, (1.25 - pillDist) * (size * 0.05));
        if (pillDist >= 0.96) {
          blend(rgba, idx, 36, 28, 21, pAlpha);
        } else {
          const rt = (by + pillH) / (2 * pillH);
          blend(rgba, idx, Math.round(lerp(242, 201, rt)), Math.round(lerp(75, 42, rt)), Math.round(lerp(61, 30, rt)), 1);
        }
      }

      // Two white pips on red badge to evoke dice / score
      const pip1 = Math.hypot(bx + 0.16, by);
      const pip2 = Math.hypot(bx, by);
      const pip3 = Math.hypot(bx - 0.16, by);
      if (pip1 < 0.048 || pip2 < 0.048 || pip3 < 0.048) {
        blend(rgba, idx, 255, 253, 245, 1);
      }
    }
  }

  return encodePng(size, size, rgba);
}

export function generateAllIcons() {
  fs.mkdirSync(publicDir, { recursive: true });
  const specs = [
    { file: 'icon-192.png', size: 192, maskable: false },
    { file: 'icon-512.png', size: 512, maskable: false },
    { file: 'icon-maskable-512.png', size: 512, maskable: true }
  ];
  for (const spec of specs) {
    const png = renderExtraRollIcon(spec.size, { maskable: spec.maskable });
    fs.writeFileSync(path.join(publicDir, spec.file), png);
  }
  return specs.map((s) => path.join(publicDir, s.file));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const files = generateAllIcons();
  console.log(`Generated ${files.length} PNG icons in public/`);
}
