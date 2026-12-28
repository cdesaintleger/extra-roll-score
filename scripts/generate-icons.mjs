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

      // Extra Roll official bright red faceted background
      const facet = ((nx + ny * 0.6) > 0.25) ? -12 : ((nx - ny * 0.8) < -0.35 ? 10 : 0);
      rgba[idx] = Math.max(0, Math.min(255, 232 + facet));
      rgba[idx + 1] = Math.max(0, Math.min(255, 54 + Math.round(facet * 0.6)));
      rgba[idx + 2] = Math.max(0, Math.min(255, 53 + Math.round(facet * 0.6)));
      rgba[idx + 3] = 255;

      // Yellow splash starburst behind emblem
      const angle = Math.atan2(ny, nx);
      const splashRadius = 0.72 + 0.1 * Math.sin(angle * 7 + 0.4) + 0.05 * Math.cos(angle * 11);
      if (dist < splashRadius * scale) {
        blend(rgba, idx, 255, 225, 53, 1);
      }

      // Scaled coordinates for main emblem
      const sx = nx / scale;
      const sy = ny / scale;

      // Cream & white Extra Roll card egg emblem with navy outline
      const ex = sx / (0.43 * (1 + 0.16 * sy));
      const ey = (sy + 0.02) / 0.56;
      const eggR = Math.hypot(ex, ey);

      // Navy drop shadow
      const shDist = Math.hypot(sx / 0.44, (sy - 0.56) / 0.09);
      if (shDist < 1) {
        blend(rgba, idx, 20, 36, 92, 0.35 * (1 - shDist));
      }

      // Egg outline (navy #14245C) + warm white/cream fill with golden glow
      if (eggR <= 1.13) {
        const edgeAlpha = Math.min(1, (1.13 - eggR) * (size * 0.06));
        if (eggR >= 0.95) {
          blend(rgba, idx, 20, 36, 92, edgeAlpha);
        } else {
          const t = (sx * 0.45 + sy * 0.55 + 0.65) / 1.3;
          const gr = Math.round(lerp(255, 245, t));
          const gg = Math.round(lerp(253, 210, t));
          const gb = Math.round(lerp(245, 110, t));
          blend(rgba, idx, gr, gg, gb, 1);

          const hx = (sx + 0.19) / 0.12;
          const hy = (sy + 0.16) / 0.24;
          const hDist = Math.hypot(hx, hy);
          if (hDist < 1) {
            blend(rgba, idx, 255, 255, 255, 0.85 * (1 - hDist * hDist));
          }
        }
      }

      // Navy pill badge at bottom
      const bx = sx;
      const by = sy - 0.48;
      const pillW = 0.34;
      const pillH = 0.145;
      const clampedX = Math.max(-pillW, Math.min(pillW, bx));
      const pillDist = Math.hypot(bx - clampedX, by) / pillH;
      if (pillDist <= 1.15) {
        const pAlpha = Math.min(1, (1.15 - pillDist) * (size * 0.05));
        blend(rgba, idx, 20, 36, 92, pAlpha);
      }

      // Three yellow dice pips on navy pill
      const pip1 = Math.hypot(bx + 0.16, by);
      const pip2 = Math.hypot(bx, by);
      const pip3 = Math.hypot(bx - 0.16, by);
      if (pip1 < 0.048 || pip2 < 0.048 || pip3 < 0.048) {
        blend(rgba, idx, 255, 225, 53, 1);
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
  const outputs = [];
  for (const spec of specs) {
    const png = renderExtraRollIcon(spec.size, { maskable: spec.maskable });
    const outPath = path.join(publicDir, spec.file);
    fs.writeFileSync(outPath, png);
    outputs.push(outPath);
  }

  // Copy 512x512 icon to Google Play assets
  const playAssetsDir = path.join(rootDir, 'docs', 'google-play', 'assets');
  fs.mkdirSync(playAssetsDir, { recursive: true });
  const playIcon = path.join(playAssetsDir, 'icon-512.png');
  fs.copyFileSync(path.join(publicDir, 'icon-512.png'), playIcon);
  outputs.push(playIcon);

  // Generate native Android mipmap launcher icons if android/ res exists
  const androidResDir = path.join(rootDir, 'android', 'app', 'src', 'main', 'res');
  if (fs.existsSync(androidResDir)) {
    const densities = [
      { dir: 'mipmap-mdpi', size: 48, fgSize: 108 },
      { dir: 'mipmap-hdpi', size: 72, fgSize: 162 },
      { dir: 'mipmap-xhdpi', size: 96, fgSize: 216 },
      { dir: 'mipmap-xxhdpi', size: 144, fgSize: 324 },
      { dir: 'mipmap-xxxhdpi', size: 192, fgSize: 432 }
    ];
    for (const d of densities) {
      const target = path.join(androidResDir, d.dir);
      if (!fs.existsSync(target)) continue;
      const launcherPng = renderExtraRollIcon(d.size, { maskable: false });
      const fgPng = renderExtraRollIcon(d.fgSize, { maskable: true });
      fs.writeFileSync(path.join(target, 'ic_launcher.png'), launcherPng);
      fs.writeFileSync(path.join(target, 'ic_launcher_round.png'), launcherPng);
      fs.writeFileSync(path.join(target, 'ic_launcher_foreground.png'), fgPng);
      outputs.push(path.join(target, 'ic_launcher.png'));
    }
  }

  return outputs;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const files = generateAllIcons();
  console.log(`Generated ${files.length} PNG icons in public/`);
}
