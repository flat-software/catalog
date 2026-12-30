import fs from "node:fs";
import path from "node:path";
import {inflateSync} from "node:zlib";

const accentCache = new Map<string, string | null>();

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return [0, 0, l];
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) {
    h = (gn - bn) / d + (gn < bn ? 6 : 0);
  } else if (max === gn) {
    h = (bn - rn) / d + 2;
  } else {
    h = (rn - gn) / d + 4;
  }
  return [(h / 6) * 360, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const hn = (((h % 360) + 360) % 360) / 360;
  if (s === 0) {
    const v = Math.round(l * 255);
    return [v, v, v];
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue2rgb = (t: number) => {
    let tn = t;
    if (tn < 0) tn += 1;
    if (tn > 1) tn -= 1;
    if (tn < 1 / 6) return p + (q - p) * 6 * tn;
    if (tn < 1 / 2) return q;
    if (tn < 2 / 3) return p + (q - p) * (2 / 3 - tn) * 6;
    return p;
  };
  return [
    Math.round(hue2rgb(hn + 1 / 3) * 255),
    Math.round(hue2rgb(hn) * 255),
    Math.round(hue2rgb(hn - 1 / 3) * 255),
  ];
}

function paethPredictor(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

interface HueBin {
  weight: number;
  r: number;
  g: number;
  b: number;
}

function createBins(): HueBin[] {
  return Array.from({length: 36}, () => ({weight: 0, r: 0, g: 0, b: 0}));
}

function accumulateColor(bins: HueBin[], r: number, g: number, b: number, countWeight = 1): number {
  const [h, s, l] = rgbToHsl(r, g, b);
  // Skip near-achromatic, very dark, or near-white pixels
  if (s < 0.18 || l < 0.09 || l > 0.92) return 0;
  const lightnessScore = Math.max(0.15, 1 - Math.abs(l - 0.5) * 1.45);
  const w = countWeight * (s * s) * lightnessScore;
  const binIdx = Math.floor(h / 10) % 36;
  const bin = bins[binIdx];
  bin.weight += w;
  bin.r += r * w;
  bin.g += g * w;
  bin.b += b * w;
  return w;
}

function finalizeBins(bins: HueBin[], coloredPixels: number, totalOpaque: number): string | null {
  // Pure monochrome icons (e.g. black/white marks) should stay neutral instead of picking noise
  if (totalOpaque > 0 && coloredPixels / totalOpaque < 0.025) {
    return null;
  }
  let bestIdx = -1;
  let bestScore = 0;
  for (let i = 0; i < bins.length; i++) {
    // Include small neighbor contribution so colors near a 10° boundary merge smoothly
    const prev = bins[(i + 35) % 36].weight * 0.35;
    const next = bins[(i + 1) % 36].weight * 0.35;
    const score = bins[i].weight + prev + next;
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }
  if (bestIdx < 0 || bins[bestIdx].weight <= 0) return null;

  // Combine winning bin with immediate neighbors if they have meaningful weight
  let sumW = 0;
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  for (const offset of [-1, 0, 1]) {
    const b = bins[(bestIdx + offset + 36) % 36];
    const factor = offset === 0 ? 1 : 0.4;
    sumW += b.weight * factor;
    sumR += b.r * factor;
    sumG += b.g * factor;
    sumB += b.b * factor;
  }
  if (sumW <= 0) return null;
  const avgR = sumR / sumW;
  const avgG = sumG / sumW;
  const avgB = sumB / sumW;
  const [h, s, l] = rgbToHsl(avgR, avgG, avgB);
  // Normalize into a refined, luminous glow band that works cleanly on both light and dark surfaces
  const normS = Math.min(0.84, Math.max(0.52, s));
  const normL = Math.min(0.58, Math.max(0.44, l));
  const [outR, outG, outB] = hslToRgb(h, normS, normL);
  return `${outR} ${outG} ${outB}`;
}

function extractFromPng(buf: Buffer): string | null {
  if (
    buf.length < 33 ||
    !buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return null;
  }

  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  let palette: Buffer | null = null;
  let trns: Buffer | null = null;
  const idatChunks: Buffer[] = [];

  let offset = 8;
  while (offset + 12 <= buf.length) {
    const length = buf.readUInt32BE(offset);
    const type = buf.subarray(offset + 4, offset + 8).toString("ascii");
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    if (dataEnd > buf.length) break;

    if (type === "IHDR" && length >= 13) {
      width = buf.readUInt32BE(dataStart);
      height = buf.readUInt32BE(dataStart + 4);
      bitDepth = buf[dataStart + 8];
      colorType = buf[dataStart + 9];
      interlace = buf[dataStart + 12];
    } else if (type === "PLTE") {
      palette = buf.subarray(dataStart, dataEnd);
    } else if (type === "tRNS") {
      trns = buf.subarray(dataStart, dataEnd);
    } else if (type === "IDAT") {
      idatChunks.push(buf.subarray(dataStart, dataEnd));
    } else if (type === "IEND") {
      break;
    }
    offset = dataEnd + 4;
  }

  if (width === 0 || height === 0 || interlace !== 0 || bitDepth !== 8 || idatChunks.length === 0) {
    return null;
  }

  const channels =
    colorType === 6 ? 4 : colorType === 2 ? 3 : colorType === 4 ? 2 : colorType === 3 || colorType === 0 ? 1 : 0;
  if (channels === 0) return null;

  let inflated: Buffer;
  try {
    inflated = inflateSync(Buffer.concat(idatChunks));
  } catch {
    return null;
  }

  const stride = width * channels;
  if (inflated.length < height * (stride + 1)) return null;

  const prevRow = new Uint8Array(stride);
  const curRow = new Uint8Array(stride);
  const bins = createBins();
  let totalOpaque = 0;
  let coloredPixels = 0;
  // Subsample large icons cleanly so extraction is always <2ms
  const step = width >= 256 ? 4 : width >= 128 ? 2 : 1;

  for (let y = 0; y < height; y++) {
    const rowOffset = y * (stride + 1);
    const filter = inflated[rowOffset];
    for (let x = 0; x < stride; x++) {
      const raw = inflated[rowOffset + 1 + x];
      const a = x >= channels ? curRow[x - channels] : 0;
      const b = prevRow[x];
      const c = x >= channels ? prevRow[x - channels] : 0;
      if (filter === 0) curRow[x] = raw;
      else if (filter === 1) curRow[x] = (raw + a) & 0xff;
      else if (filter === 2) curRow[x] = (raw + b) & 0xff;
      else if (filter === 3) curRow[x] = (raw + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) curRow[x] = (raw + paethPredictor(a, b, c)) & 0xff;
      else curRow[x] = raw;
    }
    prevRow.set(curRow);

    if (y % step !== 0) continue;

    for (let px = 0; px < width; px += step) {
      const i = px * channels;
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 255;
      if (colorType === 6) {
        r = curRow[i];
        g = curRow[i + 1];
        b = curRow[i + 2];
        a = curRow[i + 3];
      } else if (colorType === 2) {
        r = curRow[i];
        g = curRow[i + 1];
        b = curRow[i + 2];
      } else if (colorType === 3 && palette) {
        const idx = curRow[i];
        if (idx * 3 + 2 < palette.length) {
          r = palette[idx * 3];
          g = palette[idx * 3 + 1];
          b = palette[idx * 3 + 2];
          a = trns && idx < trns.length ? trns[idx] : 255;
        } else {
          a = 0;
        }
      } else if (colorType === 4) {
        r = g = b = curRow[i];
        a = curRow[i + 1];
      } else {
        r = g = b = curRow[i];
      }
      if (a < 140) continue;
      totalOpaque++;
      if (accumulateColor(bins, r, g, b) > 0) {
        coloredPixels++;
      }
    }
  }

  return finalizeBins(bins, coloredPixels, totalOpaque);
}

function extractFromSvg(svgText: string): string | null {
  const bins = createBins();
  let total = 0;
  let colored = 0;

  const hexRe = /#([0-9a-fA-F]{6})\b/g;
  let m: RegExpExecArray | null;
  while ((m = hexRe.exec(svgText)) !== null) {
    const hex = m[1];
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    total++;
    if (accumulateColor(bins, r, g, b) > 0) colored++;
  }

  const rgbRe = /rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)/g;
  while ((m = rgbRe.exec(svgText)) !== null) {
    const r = Number(m[1]);
    const g = Number(m[2]);
    const b = Number(m[3]);
    total++;
    if (accumulateColor(bins, r, g, b) > 0) colored++;
  }

  return finalizeBins(bins, colored, total);
}

function pickSamplingIcon(appDir: string, fallbackIcon: string | null): string | null {
  const iconsDir = path.join(appDir, "icons");
  if (fs.existsSync(iconsDir)) {
    const entries = fs.readdirSync(iconsDir);
    // Prefer a fast medium PNG (64 or 128) for exact raster color distribution
    for (const preferred of ["icon128.png", "128.png", "icon64.png", "64.png", "icon256.png", "256.png", "icon512.png"]) {
      if (entries.includes(preferred)) {
        return path.join(iconsDir, preferred);
      }
    }
    const anyPng = entries.find((f) => f.toLowerCase().endsWith(".png") && !f.toLowerCase().includes("symbolic"));
    if (anyPng) return path.join(iconsDir, anyPng);
  }
  return fallbackIcon;
}

export function extractIconAccent(appDir: string, bestIcon: string | null): string | null {
  const target = pickSamplingIcon(appDir, bestIcon);
  if (!target || !fs.existsSync(target)) return null;

  const stat = fs.statSync(target);
  const cacheKey = `${target}:${stat.size}:${stat.mtimeMs}`;
  if (accentCache.has(cacheKey)) {
    return accentCache.get(cacheKey) ?? null;
  }

  let result: string | null = null;
  const ext = path.extname(target).toLowerCase();
  try {
    if (ext === ".png") {
      result = extractFromPng(fs.readFileSync(target));
    } else if (ext === ".svg") {
      result = extractFromSvg(fs.readFileSync(target, "utf-8"));
    }
  } catch {
    result = null;
  }

  accentCache.set(cacheKey, result);
  return result;
}
