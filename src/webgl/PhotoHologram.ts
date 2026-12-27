import { SeededRandom } from './utils/SeededRandom';
import type { DepthMapData } from '../ai/DepthPipeline';
import type { ProceduralMemoryTheme } from '../config/memories';

// =============================================================================
//  Photo → Particle Hologram
//  Rasterises a photo into a 256×256 offscreen canvas, then importance-samples
//  pixels into a framed 3D volumetric point-cloud. When an on-device AI DepthMap
//  is provided, maps depth [0..1] → Z [-1.6, +2.4] with pow(d, 1.15) relief and
//  applies a Sobel edge-artifact filter + deep-background fade.
// =============================================================================

export const PHOTO_SAMPLE_SIZE = 256;

export const PHOTO_LAYOUT = {
  centerY: 0.6,
  maxHeight: 11,
  maxWidth: 15,
  /** Luminance fallback → Z depth relief (world units). */
  relief: 1.5,
  /** True volumetric AI depth Z range (world units): [-1.6, +2.4]. */
  depthZMin: -1.6,
  depthZMax: 2.4,
  depthGamma: 1.15,
  /** Sobel edge discontinuity threshold (suppresses stretched curtain artifacts). */
  edgeGradientCut: 0.14,
  /** Deep-background fade threshold. */
  backgroundDepthFade: 0.18,
  /** Cylindrical curvature of the holographic panel (world units at the edges). */
  curvature: 0.55,
  /** Share of particles forming the glowing champagne-gold frame. */
  frameShare: 0.07,
  frameMargin: 0.55,
} as const;

export interface PhotoPixels {
  /** RGBA bytes of a PHOTO_SAMPLE_SIZE² canvas. */
  data: Uint8ClampedArray;
  size: number;
  /** Region of the canvas actually covered by the image (contain-fit). */
  rect: { x: number; y: number; w: number; h: number };
}

export type PhotoSource = 'loading' | 'photo' | 'fallback';

/** Loads an image with CORS enabled and rasterises it. Rejects on any failure. */
export function loadPhotoPixels(url: string, timeoutMs = 8000): Promise<PhotoPixels> {
  return new Promise((resolve, reject) => {
    if (!url) {
      reject(new Error('COUPLE_PHOTO_URL is empty'));
      return;
    }
    const img = new Image();
    let timer = 0;
    const cleanup = (): void => {
      window.clearTimeout(timer);
      img.onload = null;
      img.onerror = null;
    };
    timer = window.setTimeout(() => {
      cleanup();
      img.src = '';
      reject(new Error(`Timed out loading ${url}`));
    }, timeoutMs);

    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => {
      cleanup();
      try {
        resolve(rasterizeImage(img));
      } catch (error) {
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    };
    img.onerror = () => {
      cleanup();
      reject(new Error(`Failed to load ${url}`));
    };
    img.src = url;
  });
}

function createSampleCanvas(): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = PHOTO_SAMPLE_SIZE;
  canvas.height = PHOTO_SAMPLE_SIZE;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('PhotoHologram: 2D canvas context unavailable');
  return { canvas, ctx };
}

export function rasterizeImage(img: HTMLImageElement): PhotoPixels {
  const S = PHOTO_SAMPLE_SIZE;
  const iw = img.naturalWidth;
  const ih = img.naturalHeight;
  if (iw === 0 || ih === 0) throw new Error('Image has zero size');

  const scale = Math.min(S / iw, S / ih);
  const w = Math.max(1, Math.round(iw * scale));
  const h = Math.max(1, Math.round(ih * scale));
  const x = Math.floor((S - w) / 2);
  const y = Math.floor((S - h) / 2);

  const { ctx } = createSampleCanvas();
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, x, y, w, h);
  // Throws a SecurityError if the canvas is tainted (missing CORS headers).
  const data = ctx.getImageData(0, 0, S, S).data;
  return { data, size: S, rect: { x, y, w, h } };
}

/**
 * Procedural romantic silhouette used when the photo is missing or blocked by
 * CORS: two rim-lit profiles leaning together under a glowing moon, with a
 * small heart floating between them.
 */
export function createFallbackPhotoPixels(): PhotoPixels {
  const S = PHOTO_SAMPLE_SIZE;
  const { ctx } = createSampleCanvas();
  const rng = new SeededRandom(1402);

  const sky = ctx.createLinearGradient(0, 0, 0, S);
  sky.addColorStop(0, '#0a0b24');
  sky.addColorStop(0.6, '#2a0d26');
  sky.addColorStop(1, '#120614');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, S, S);

  const moon = ctx.createRadialGradient(128, 104, 6, 128, 104, 122);
  moon.addColorStop(0, '#fff8e6');
  moon.addColorStop(0.26, '#ffdca6');
  moon.addColorStop(0.42, 'rgba(242,181,196,0.55)');
  moon.addColorStop(1, 'rgba(42,13,38,0)');
  ctx.fillStyle = moon;
  ctx.fillRect(0, 0, S, S);

  for (let i = 0; i < 70; i++) {
    ctx.fillStyle = `rgba(255,255,255,${rng.range(0.35, 0.95).toFixed(2)})`;
    const r = rng.range(0.5, 1.4);
    ctx.beginPath();
    ctx.arc(rng.range(0, S), rng.range(0, S * 0.55), r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Her (left): long hair flowing down her back.
  const her = new Path2D();
  her.ellipse(70, 268, 60, 74, 0, 0, Math.PI * 2); // shoulders
  her.rect(92, 140, 20, 50); // neck
  her.ellipse(103, 124, 24, 29, -0.15, 0, Math.PI * 2); // head
  her.ellipse(124, 129, 5, 6, 0, 0, Math.PI * 2); // nose
  her.ellipse(90, 150, 22, 42, 0.25, 0, Math.PI * 2); // hair

  // Him (right): slightly taller, short hair.
  const him = new Path2D();
  him.ellipse(188, 268, 64, 78, 0, 0, Math.PI * 2);
  him.rect(144, 136, 22, 50);
  him.ellipse(157, 116, 25, 31, 0.15, 0, Math.PI * 2);
  him.ellipse(133, 121, 5, 6, 0, 0, Math.PI * 2);
  him.ellipse(162, 96, 24, 15, 0.2, 0, Math.PI * 2); // hair

  ctx.save();
  ctx.shadowColor = 'rgba(255,205,170,0.95)';
  ctx.shadowBlur = 14;
  ctx.fillStyle = '#07040c';
  ctx.fill(her);
  ctx.fill(him);
  ctx.restore();

  // Floating heart between their foreheads.
  ctx.save();
  ctx.translate(129, 66);
  ctx.scale(0.9, 0.9);
  ctx.shadowColor = '#ff9db5';
  ctx.shadowBlur = 16;
  ctx.fillStyle = '#ff6f91';
  ctx.beginPath();
  ctx.moveTo(0, 6);
  ctx.bezierCurveTo(-14, -6, -8, -18, 0, -10);
  ctx.bezierCurveTo(8, -18, 14, -6, 0, 6);
  ctx.fill();
  ctx.restore();

  const data = ctx.getImageData(0, 0, S, S).data;
  return { data, size: S, rect: { x: 0, y: 0, w: S, h: S } };
}

/**
 * Generates bespoke romantic procedural portraits for milestone Memory Stars
 * when external `/memories/*.jpg` files have not yet been placed on disk.
 */
export function createThemedMemoryPhotoPixels(
  theme: ProceduralMemoryTheme = 'official-handhold',
): PhotoPixels {
  if (theme === 'official-handhold') {
    return createFallbackPhotoPixels();
  }

  const S = PHOTO_SAMPLE_SIZE;
  const { ctx } = createSampleCanvas();
  const rng = new SeededRandom(theme === 'first-met' ? 103 : 2512);

  if (theme === 'first-met') {
    // 01/03: Spring dusk twilight with warm cherry/apricot blossom glow & two meeting silhouettes
    const sky = ctx.createLinearGradient(0, 0, 0, S);
    sky.addColorStop(0, '#121536');
    sky.addColorStop(0.55, '#3b1c3c');
    sky.addColorStop(1, '#1a0c20');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, S, S);

    const sun = ctx.createRadialGradient(128, 126, 8, 128, 126, 118);
    sun.addColorStop(0, '#fff4df');
    sun.addColorStop(0.28, '#f7b7a3');
    sun.addColorStop(0.62, 'rgba(229,185,111,0.32)');
    sun.addColorStop(1, 'rgba(26,12,32,0)');
    ctx.fillStyle = sun;
    ctx.fillRect(0, 0, S, S);

    // Drifting spring blossom petals
    for (let i = 0; i < 65; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,196,214,0.82)' : 'rgba(255,236,195,0.75)';
      ctx.beginPath();
      ctx.ellipse(
        rng.range(16, S - 16),
        rng.range(14, S - 40),
        rng.range(1.2, 2.8),
        rng.range(0.8, 1.7),
        rng.range(0, Math.PI),
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }

    // Two silhouettes facing each other across the glowing horizon
    ctx.save();
    ctx.shadowColor = 'rgba(255,214,175,0.95)';
    ctx.shadowBlur = 13;
    ctx.fillStyle = '#090510';
    ctx.beginPath();
    ctx.ellipse(96, 134, 18, 22, -0.08, 0, Math.PI * 2);
    ctx.ellipse(92, 226, 40, 68, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.ellipse(162, 126, 19, 24, 0.08, 0, Math.PI * 2);
    ctx.ellipse(166, 226, 44, 74, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else {
    // 25/12: First peaceful Christmas Eve — starry aurora sky, glowing Christmas tree & couple
    const sky = ctx.createLinearGradient(0, 0, 0, S);
    sky.addColorStop(0, '#071226');
    sky.addColorStop(0.55, '#132a38');
    sky.addColorStop(1, '#090814');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, S, S);

    const starGlow = ctx.createRadialGradient(128, 56, 3, 128, 56, 98);
    starGlow.addColorStop(0, '#fffdf0');
    starGlow.addColorStop(0.22, '#ffe09e');
    starGlow.addColorStop(0.55, 'rgba(65,180,155,0.32)');
    starGlow.addColorStop(1, 'rgba(9,8,20,0)');
    ctx.fillStyle = starGlow;
    ctx.fillRect(0, 0, S, S);

    // Glowing Christmas tree tiers in center-background
    ctx.save();
    ctx.fillStyle = 'rgba(245,216,154,0.85)';
    ctx.shadowColor = '#ffd98a';
    ctx.shadowBlur = 16;
    for (let tier = 0; tier < 4; tier++) {
      const topY = 58 + tier * 26;
      const halfW = 24 + tier * 15;
      ctx.beginPath();
      ctx.moveTo(128, topY);
      ctx.lineTo(128 - halfW, topY + 36);
      ctx.lineTo(128 + halfW, topY + 36);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Couple silhouettes admiring the tree side by side
    ctx.save();
    ctx.shadowColor = 'rgba(255,220,165,0.92)';
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#07050e';
    ctx.beginPath();
    ctx.ellipse(106, 152, 17, 21, 0, 0, Math.PI * 2);
    ctx.ellipse(102, 236, 38, 62, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(150, 144, 18, 22, 0, 0, Math.PI * 2);
    ctx.ellipse(154, 236, 42, 68, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const data = ctx.getImageData(0, 0, S, S).data;
  return { data, size: S, rect: { x: 0, y: 0, w: S, h: S } };
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function sampleDepthBilinear(depth: DepthMapData, u: number, v: number): number {
  const fx = Math.max(0, Math.min(depth.width - 1, u * (depth.width - 1)));
  const fy = Math.max(0, Math.min(depth.height - 1, v * (depth.height - 1)));
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const x1 = Math.min(depth.width - 1, x0 + 1);
  const y1 = Math.min(depth.height - 1, y0 + 1);
  const tx = fx - x0;
  const ty = fy - y0;

  const vals = depth.values;
  const w = depth.width;
  const d00 = vals[y0 * w + x0];
  const d10 = vals[y0 * w + x1];
  const d01 = vals[y1 * w + x0];
  const d11 = vals[y1 * w + x1];

  const top = d00 + (d10 - d00) * tx;
  const bot = d01 + (d11 - d01) * tx;
  return top + (bot - top) * ty;
}

/**
 * Writes `count` holographic samples into `outPos` (xyz) and `outColor`
 * (RGBA bytes: sRGB colour + intensity/4 in alpha). Sample j is written to a
 * shuffled particle slot so every morph into the portrait streams from all
 * over the previous shape.
 */
export function buildPhotoLayout(
  pixels: PhotoPixels,
  count: number,
  rng: SeededRandom,
  outPos: Float32Array,
  outColor: Uint8Array,
  depthMap?: DepthMapData,
): void {
  const L = PHOTO_LAYOUT;
  const S = pixels.size;
  const { x: rx, y: ry, w: rw, h: rh } = pixels.rect;
  const data = pixels.data;

  const aspect = rw / rh;
  let planeH: number = L.maxHeight;
  let planeW = planeH * aspect;
  if (planeW > L.maxWidth) {
    planeW = L.maxWidth;
    planeH = planeW / aspect;
  }
  const halfW = planeW / 2;

  const cells = rw * rh;
  const cdf = new Float32Array(cells);
  const cellDepth = depthMap ? new Float32Array(cells) : null;
  const cellFade = depthMap ? new Float32Array(cells) : null;

  let total = 0;
  if (depthMap && cellDepth && cellFade) {
    // Pre-sample depth grid aligned to the contain-fitted image rect
    for (let py = 0; py < rh; py++) {
      const v = (py + 0.5) / rh;
      for (let px = 0; px < rw; px++) {
        const u = (px + 0.5) / rw;
        cellDepth[py * rw + px] = sampleDepthBilinear(depthMap, u, v);
      }
    }

    // Sobel / local depth-gradient edge-artifact filter + deep-background fade
    for (let py = 0; py < rh; py++) {
      const yUp = Math.max(0, py - 1);
      const yDn = Math.min(rh - 1, py + 1);
      for (let px = 0; px < rw; px++) {
        const xLt = Math.max(0, px - 1);
        const xRt = Math.min(rw - 1, px + 1);
        const cell = py * rw + px;

        const d = cellDepth[cell];
        const dLeft = cellDepth[py * rw + xLt];
        const dRight = cellDepth[py * rw + xRt];
        const dUp = cellDepth[yUp * rw + px];
        const dDown = cellDepth[yDn * rw + px];

        const gradient = Math.abs(dRight - dLeft) + Math.abs(dDown - dUp);
        const edgeSurvival =
          gradient > L.edgeGradientCut ? 0 : 1 - smoothstep(L.edgeGradientCut * 0.6, L.edgeGradientCut, gradient);
        const bgFade = d < L.backgroundDepthFade ? 0.06 + 0.94 * smoothstep(0.03, L.backgroundDepthFade, d) : 1.0;

        const idx = ((ry + py) * S + (rx + px)) * 4;
        const alpha = data[idx + 3] / 255;
        const lum = (0.2126 * data[idx] + 0.7152 * data[idx + 1] + 0.0722 * data[idx + 2]) / 255;

        const foregroundBoost = 0.25 + 0.75 * Math.pow(Math.max(0, Math.min(1, d)), L.depthGamma);
        const weight = alpha * (0.3 + 0.7 * lum) * foregroundBoost * edgeSurvival * bgFade;

        cellFade[cell] = edgeSurvival * bgFade;
        total += weight;
        cdf[cell] = total;
      }
    }
  }

  // Luminance fallback (when no AI depth map, or if edge filtering left zero weight)
  const useVolumetricDepth = Boolean(depthMap && cellDepth && cellFade && total > 0);
  if (!useVolumetricDepth) {
    total = 0;
    for (let py = 0; py < rh; py++) {
      for (let px = 0; px < rw; px++) {
        const idx = ((ry + py) * S + (rx + px)) * 4;
        const lum = (0.2126 * data[idx] + 0.7152 * data[idx + 1] + 0.0722 * data[idx + 2]) / 255;
        total += (data[idx + 3] / 255) * (0.18 + lum);
        cdf[py * rw + px] = total;
      }
    }
  }
  if (total <= 0) throw new Error('Photo has no visible pixels');

  const permutation = new Uint32Array(count);
  for (let i = 0; i < count; i++) permutation[i] = i;
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    const tmp = permutation[i];
    permutation[i] = permutation[j];
    permutation[j] = tmp;
  }

  const nFrame = Math.floor(count * L.frameShare);
  const nPixels = count - nFrame;
  let cursor = 0;

  const write = (x: number, y: number, z: number, r: number, g: number, b: number, intensity: number): void => {
    const slot = permutation[cursor++];
    outPos[slot * 3] = x;
    outPos[slot * 3 + 1] = y;
    outPos[slot * 3 + 2] = z;
    outColor[slot * 4] = r;
    outColor[slot * 4 + 1] = g;
    outColor[slot * 4 + 2] = b;
    outColor[slot * 4 + 3] = Math.max(0, Math.min(255, Math.round((intensity / 4) * 255)));
  };

  const zSpan = L.depthZMax - L.depthZMin;

  for (let i = 0; i < nPixels; i++) {
    const target = rng.next() * total;
    let lo = 0;
    let hi = cells - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cdf[mid] < target) lo = mid + 1;
      else hi = mid;
    }
    const px = lo % rw;
    const py = (lo / rw) | 0;
    const idx = ((ry + py) * S + (rx + px)) * 4;
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];

    const sx = (px + rng.next()) / rw;
    const sy = (py + rng.next()) / rh;
    const x = (sx - 0.5) * planeW;
    const y = (0.5 - sy) * planeH + L.centerY;
    const edge = x / halfW;

    let z: number;
    let intensity = 1.0;

    if (useVolumetricDepth && cellDepth && cellFade) {
      const rawDepth = cellDepth[lo];
      const curved = Math.pow(Math.max(0, Math.min(1, rawDepth)), L.depthGamma);
      z = L.depthZMin + curved * zSpan - edge * edge * 0.22 + rng.gauss() * 0.015;
      // Foreground subjects pop with slightly richer sparkle; deep background gently fades out
      intensity = (0.35 + 0.85 * cellFade[lo]) * (0.78 + 0.36 * curved);
    } else {
      const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
      z = (lum - 0.5) * L.relief - edge * edge * L.curvature + rng.gauss() * 0.025;
    }

    write(x, y, z, r, g, b, intensity);
  }

  // ---- Champagne-gold frame: double border, corner sparkles, crowning heart ----
  const fw = halfW + L.frameMargin;
  const fh = planeH / 2 + L.frameMargin;
  const frameZ = (x: number): number => {
    const e = Math.min(1.15, Math.abs(x) / halfW);
    return -e * e * L.curvature;
  };
  const rectPoint = (hw: number, hh: number): [number, number] => {
    const perimeter = 4 * (hw + hh);
    let d = rng.next() * perimeter;
    if (d < 2 * hw) return [-hw + d, hh];
    d -= 2 * hw;
    if (d < 2 * hh) return [hw, hh - d];
    d -= 2 * hh;
    if (d < 2 * hw) return [hw - d, -hh];
    d -= 2 * hw;
    return [-hw, -hh + d];
  };

  for (let i = 0; i < nFrame; i++) {
    const roll = rng.next();
    let x: number;
    let y: number;
    let intensity = 1.25;
    if (roll < 0.58) {
      [x, y] = rectPoint(fw, fh);
      x += rng.gauss() * 0.02;
      y += rng.gauss() * 0.02;
    } else if (roll < 0.83) {
      [x, y] = rectPoint(fw - 0.28, fh - 0.28);
      intensity = 0.8;
    } else if (roll < 0.95) {
      const cx = rng.next() < 0.5 ? -fw : fw;
      const cy = rng.next() < 0.5 ? -fh : fh;
      const a = Math.floor(rng.next() * 4) * (Math.PI / 2) + Math.PI / 4 * (rng.next() < 0.3 ? 1 : 0);
      const s = 0.65 * Math.pow(rng.next(), 1.6);
      x = cx + Math.cos(a) * s + rng.gauss() * 0.012;
      y = cy + Math.sin(a) * s + rng.gauss() * 0.012;
      intensity = 1.9 * (1 - s / 0.8);
    } else {
      const t = rng.next() * Math.PI * 2;
      const st = Math.sin(t);
      x = 0.028 * 16 * st * st * st;
      y = fh + 0.15 + 0.028 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
      intensity = 1.6;
    }
    write(x, y + L.centerY, frameZ(x) + rng.gauss() * 0.02, 245, 216, 154, intensity);
  }
}
