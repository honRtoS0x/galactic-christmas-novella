import type { DepthDevice, DepthWorkerRequest, DepthWorkerResponse } from './depthWorker';

export interface DepthMapData {
  width: number;
  height: number;
  /** Normalized depth in [0.0 .. 1.0] (1.0 = closest foreground, 0.0 = farthest background). */
  values: Float32Array;
  source: 'prebaked' | 'cache' | 'ai';
}

export interface DepthProgressEvent {
  stage: 'prebaked' | 'cache' | 'model' | 'infer' | 'done';
  progress: number;
  label: string;
  device?: DepthDevice;
}

const DB_NAME = 'galaxy-depth-cache';
const STORE_NAME = 'depths';
const DB_VERSION = 1;
const MAX_INFER_DIM = 518;

interface CachedDepthRecord {
  key: string;
  width: number;
  height: number;
  buffer: ArrayBuffer;
  savedAt: number;
}

let sharedWorker: Worker | null = null;
let nextRequestId = 1;
let lastComputedDepth: DepthMapData | null = null;

/** Returns the most recently resolved depth map (used by Ctrl+Shift+D dev exporter). */
export function getLastComputedDepthMap(): DepthMapData | null {
  return lastComputedDepth;
}

/** Terminates the lazy AI Web Worker cleanly (e.g. on app unmount). */
export function terminateDepthWorker(): void {
  if (sharedWorker) {
    sharedWorker.terminate();
    sharedWorker = null;
  }
}

/**
 * Developer shortcut helper (`Ctrl + Shift + D`):
 * Downloads the currently computed depth map as a clean grayscale PNG
 * ready to drop into `public/memories/` for 0ms pre-baked production loading.
 */
export function downloadDepthMapPng(
  depth: DepthMapData | null = lastComputedDepth,
  filename = 'depth-map.png',
): boolean {
  if (!depth || depth.width <= 0 || depth.height <= 0) return false;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = depth.width;
    canvas.height = depth.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;

    const imageData = ctx.createImageData(depth.width, depth.height);
    const out = imageData.data;
    const vals = depth.values;
    const count = depth.width * depth.height;
    for (let i = 0; i < count; i++) {
      const g = Math.max(0, Math.min(255, Math.round(vals[i] * 255)));
      const i4 = i * 4;
      out[i4] = g;
      out[i4 + 1] = g;
      out[i4 + 2] = g;
      out[i4 + 3] = 255;
    }
    ctx.putImageData(imageData, 0, 0);

    const link = document.createElement('a');
    link.download = filename;
    link.href = canvas.toDataURL('image/png');
    document.body.appendChild(link);
    link.click();
    link.remove();
    return true;
  } catch {
    return false;
  }
}

/**
 * Hybrid Depth Pipeline:
 *   1. If `prebakedDepthUrl` is given and loads cleanly -> 0ms grayscale read.
 *   2. Check IndexedDB (`galaxy-depth-cache`) keyed by URL / resized pixel content hash.
 *   3. Otherwise send resized photo (<= 518px) to lazy `depthWorker.ts`, cache in IndexedDB, and return [0..1] depth.
 */
export async function resolveDepthMap(
  photoUrl: string,
  prebakedDepthUrl?: string,
  onProgress?: (event: DepthProgressEvent) => void,
): Promise<DepthMapData> {
  // --- Tier 1: Pre-baked grayscale depth PNG (0ms AI wait) ---
  if (prebakedDepthUrl && prebakedDepthUrl.trim().length > 0) {
    try {
      const prebaked = await loadPrebakedDepthPng(prebakedDepthUrl.trim());
      lastComputedDepth = prebaked;
      onProgress?.({
        stage: 'prebaked',
        progress: 100,
        label: 'Đã tải bản đồ chiều sâu 3D tức thì ✨',
      });
      return prebaked;
    } catch {
      // Fall through cleanly to IndexedDB cache / live AI worker
    }
  }

  // Decode & resize photo once (<= 518px) so we can hash pixels & feed the worker if needed
  const img = await loadImageElement(photoUrl);
  const resized = resizeImageToRgba(img, MAX_INFER_DIM);
  const cacheKey = computeCacheKey(photoUrl, resized.rgba, resized.width, resized.height);

  // --- Tier 2: IndexedDB cache ---
  const cached = await readDepthCache(cacheKey);
  if (cached) {
    lastComputedDepth = cached;
    onProgress?.({
      stage: 'cache',
      progress: 100,
      label: 'Đang kết tụ hạt cát thành khối 3D...',
    });
    return cached;
  }

  // --- Tier 3: Lazy on-device AI inference in dedicated module Web Worker ---
  onProgress?.({
    stage: 'model',
    progress: 4,
    label: 'Đang đánh thức AI tách chiều sâu 3D...',
  });

  const inferred = await runWorkerInference(resized.rgba, resized.width, resized.height, onProgress);
  lastComputedDepth = inferred;

  // Store asynchronously in IndexedDB without blocking return
  void writeDepthCache(cacheKey, inferred);

  onProgress?.({
    stage: 'done',
    progress: 100,
    label: 'Đang kết tụ hạt cát thành khối 3D...',
  });
  return inferred;
}

/** Loads an HTMLImageElement with CORS enabled for both remote URLs and local blob/data URLs. */
export function loadImageElement(url: string, timeoutMs = 12_000): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    let timer = 0;
    const cleanup = () => {
      window.clearTimeout(timer);
      img.onload = null;
      img.onerror = null;
    };
    timer = window.setTimeout(() => {
      cleanup();
      reject(new Error(`Timed out loading image: ${url}`));
    }, timeoutMs);

    if (!url.startsWith('blob:') && !url.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
    img.decoding = 'async';
    img.onload = () => {
      cleanup();
      if (img.naturalWidth === 0 || img.naturalHeight === 0) {
        reject(new Error('Image has zero dimensions'));
        return;
      }
      resolve(img);
    };
    img.onerror = () => {
      cleanup();
      reject(new Error(`Failed to load image: ${url}`));
    };
    img.src = url;
  });
}

// -----------------------------------------------------------------------------
//  Internal helpers
// -----------------------------------------------------------------------------

async function loadPrebakedDepthPng(url: string): Promise<DepthMapData> {
  const img = await loadImageElement(url, 6_000);
  const { rgba, width, height } = resizeImageToRgba(img, MAX_INFER_DIM);
  const count = width * height;
  const values = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const i4 = i * 4;
    values[i] = (0.299 * rgba[i4] + 0.587 * rgba[i4 + 1] + 0.114 * rgba[i4 + 2]) / 255;
  }
  return { width, height, values, source: 'prebaked' };
}

function resizeImageToRgba(
  img: HTMLImageElement,
  maxDim: number,
): { rgba: Uint8ClampedArray; width: number; height: number } {
  const iw = img.naturalWidth;
  const ih = img.naturalHeight;
  const scale = Math.min(1, maxDim / Math.max(iw, ih));
  const width = Math.max(1, Math.round(iw * scale));
  const height = Math.max(1, Math.round(ih * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('DepthPipeline: 2D canvas context unavailable');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, width, height);
  const rgba = ctx.getImageData(0, 0, width, height).data;
  return { rgba, width, height };
}

/** Fast deterministic FNV-1a content hash so uploaded blob/data photos hit IndexedDB cache too. */
function computeCacheKey(
  photoUrl: string,
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
): string {
  let hash = 0x811c9dc5;
  const stride = Math.max(4, Math.floor(rgba.length / 4096) * 4);
  for (let i = 0; i < rgba.length; i += stride) {
    hash ^= rgba[i];
    hash = Math.imul(hash, 0x01000193);
    hash ^= rgba[i + 1];
    hash = Math.imul(hash, 0x01000193);
    hash ^= rgba[i + 2];
    hash = Math.imul(hash, 0x01000193);
  }
  const hex = (hash >>> 0).toString(16).padStart(8, '0');
  const stableUrl = photoUrl.startsWith('blob:') || photoUrl.startsWith('data:') ? 'upload' : photoUrl;
  return `v1:${stableUrl}:${width}x${height}:${hex}`;
}

function getOrCreateWorker(): Worker {
  if (!sharedWorker) {
    sharedWorker = new Worker(new URL('./depthWorker.ts', import.meta.url), { type: 'module' });
  }
  return sharedWorker;
}

function runWorkerInference(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  onProgress?: (event: DepthProgressEvent) => void,
): Promise<DepthMapData> {
  return new Promise((resolve, reject) => {
    const worker = getOrCreateWorker();
    const id = nextRequestId++;

    const handleMessage = (event: MessageEvent<DepthWorkerResponse>) => {
      const msg = event.data;
      if (!msg || msg.id !== id) return;

      if (msg.type === 'progress') {
        onProgress?.({
          stage: msg.stage,
          progress: msg.progress,
          device: msg.device,
          label:
            msg.stage === 'model'
              ? 'Đang đánh thức AI tách chiều sâu 3D...'
              : 'Đang kết tụ hạt cát thành khối 3D...',
        });
        return;
      }

      cleanup();
      if (msg.type === 'error') {
        reject(new Error(msg.message));
        return;
      }

      resolve({
        width: msg.width,
        height: msg.height,
        values: new Float32Array(msg.depthBuffer),
        source: 'ai',
      });
    };

    const handleError = (err: ErrorEvent) => {
      cleanup();
      reject(new Error(err.message || 'Depth worker crashed'));
    };

    const cleanup = () => {
      worker.removeEventListener('message', handleMessage);
      worker.removeEventListener('error', handleError);
    };

    worker.addEventListener('message', handleMessage);
    worker.addEventListener('error', handleError);

    // Copy into a dedicated ArrayBuffer for safe zero-copy transfer
    const copy = new Uint8ClampedArray(rgba);
    const req: DepthWorkerRequest = {
      id,
      type: 'estimate',
      rgbaBuffer: copy.buffer,
      width,
      height,
    };
    worker.postMessage(req, [copy.buffer]);
  });
}

function openCacheDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'key' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function readDepthCache(key: string): Promise<DepthMapData | null> {
  const db = await openCacheDb();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => {
        const rec = req.result as CachedDepthRecord | undefined;
        db.close();
        if (!rec || !rec.buffer || rec.width <= 0 || rec.height <= 0) {
          resolve(null);
          return;
        }
        resolve({
          width: rec.width,
          height: rec.height,
          values: new Float32Array(rec.buffer),
          source: 'cache',
        });
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

async function writeDepthCache(key: string, data: DepthMapData): Promise<void> {
  const db = await openCacheDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const record: CachedDepthRecord = {
        key,
        width: data.width,
        height: data.height,
        buffer: data.values.slice().buffer,
        savedAt: Date.now(),
      };
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}
