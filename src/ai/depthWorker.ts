/// <reference lib="webworker" />
import {
  env,
  pipeline,
  RawImage,
  type DepthEstimationOutput,
  type DepthEstimationPipeline,
} from '@huggingface/transformers';

// Avoid probing local `/models/` on static hosting; fetch quantized ONNX weights from Hugging Face Hub.
env.allowLocalModels = false;

const MODEL_ID = 'onnx-community/depth-anything-v2-small';

export type DepthDevice = 'webgpu' | 'wasm';

export interface DepthWorkerRequest {
  id: number;
  type: 'estimate';
  rgbaBuffer: ArrayBuffer;
  width: number;
  height: number;
}

export type DepthWorkerResponse =
  | {
      id: number;
      type: 'progress';
      stage: 'model' | 'infer';
      progress: number;
      device: DepthDevice;
    }
  | {
      id: number;
      type: 'result';
      width: number;
      height: number;
      depthBuffer: ArrayBuffer;
      device: DepthDevice;
    }
  | {
      id: number;
      type: 'error';
      message: string;
    };

let estimatorPromise: Promise<{ pipe: DepthEstimationPipeline; device: DepthDevice }> | null = null;
let activeDevice: DepthDevice = 'wasm';

async function supportsWebGPU(): Promise<boolean> {
  try {
    const nav = self.navigator as Navigator & {
      gpu?: { requestAdapter: () => Promise<unknown | null> };
    };
    if (!nav.gpu) return false;
    const adapter = await nav.gpu.requestAdapter();
    return adapter !== null;
  } catch {
    return false;
  }
}

async function getEstimator(requestId: number): Promise<{
  pipe: DepthEstimationPipeline;
  device: DepthDevice;
}> {
  if (estimatorPromise) return estimatorPromise;

  const pending: Promise<{ pipe: DepthEstimationPipeline; device: DepthDevice }> = (async (): Promise<{
    pipe: DepthEstimationPipeline;
    device: DepthDevice;
  }> => {
    const fileProgress = new Map<string, number>();

    const onModelProgress = (info: {
      status?: string;
      file?: string;
      progress?: number;
      loaded?: number;
      total?: number;
    }) => {
      let pct = 0;
      if (info.file) {
        if (info.status === 'done') {
          fileProgress.set(info.file, 100);
        } else if (typeof info.progress === 'number') {
          fileProgress.set(info.file, Math.max(0, Math.min(100, info.progress)));
        } else if (
          typeof info.loaded === 'number' &&
          typeof info.total === 'number' &&
          info.total > 0
        ) {
          fileProgress.set(info.file, Math.min(100, (info.loaded / info.total) * 100));
        }
        let sum = 0;
        for (const v of fileProgress.values()) sum += v;
        pct = fileProgress.size > 0 ? sum / fileProgress.size : 0;
      } else if (typeof info.progress === 'number') {
        pct = info.progress;
      }

      const msg: DepthWorkerResponse = {
        id: requestId,
        type: 'progress',
        stage: 'model',
        progress: Math.round(Math.max(0, Math.min(99, pct))),
        device: activeDevice,
      };
      self.postMessage(msg);
    };

    const loadOnDevice = async (device: DepthDevice): Promise<DepthEstimationPipeline> => {
      activeDevice = device;
      const created = await (
        pipeline as unknown as (
          task: 'depth-estimation',
          model: string,
          options: Record<string, unknown>,
        ) => Promise<DepthEstimationPipeline>
      )('depth-estimation', MODEL_ID, {
        dtype: 'q8',
        device,
        progress_callback: onModelProgress,
      });
      return created;
    };

    const tryWebGPU = await supportsWebGPU();
    if (tryWebGPU) {
      try {
        const pipe = await loadOnDevice('webgpu');
        return { pipe, device: 'webgpu' as const };
      } catch {
        // Gracefully fall back to WASM if WebGPU shaders/adapter fail
      }
    }

    const pipe = await loadOnDevice('wasm');
    return { pipe, device: 'wasm' as const };
  })().catch((err) => {
    estimatorPromise = null;
    throw err;
  });

  estimatorPromise = pending;
  return pending;
}

function normalizeDepthOutput(output: DepthEstimationOutput): {
  width: number;
  height: number;
  values: Float32Array;
} {
  const tensor = output.predicted_depth;
  if (tensor && Array.isArray(tensor.dims) && tensor.dims.length >= 2) {
    const height = Number(tensor.dims[tensor.dims.length - 2]);
    const width = Number(tensor.dims[tensor.dims.length - 1]);
    const raw = tensor.data as ArrayLike<number>;
    const count = width * height;

    if (count > 0 && raw.length >= count) {
      let minVal = Infinity;
      let maxVal = -Infinity;
      for (let i = 0; i < count; i++) {
        const v = Number(raw[i]);
        if (v < minVal) minVal = v;
        if (v > maxVal) maxVal = v;
      }
      const span = maxVal - minVal;
      const values = new Float32Array(count);
      if (span > 1e-6) {
        const inv = 1 / span;
        for (let i = 0; i < count; i++) {
          values[i] = (Number(raw[i]) - minVal) * inv;
        }
      } else {
        values.fill(0.5);
      }
      return { width, height, values };
    }
  }

  // Fallback to output.depth RawImage (already normalized 0..255)
  const img = output.depth;
  const count = img.width * img.height;
  const values = new Float32Array(count);
  const step = Math.max(1, img.channels);
  for (let i = 0; i < count; i++) {
    values[i] = img.data[i * step] / 255;
  }
  return { width: img.width, height: img.height, values };
}

self.addEventListener('message', (event: MessageEvent<DepthWorkerRequest>) => {
  const req = event.data;
  if (!req || req.type !== 'estimate') return;

  void (async () => {
    try {
      const { pipe, device } = await getEstimator(req.id);

      const inferNotice: DepthWorkerResponse = {
        id: req.id,
        type: 'progress',
        stage: 'infer',
        progress: 96,
        device,
      };
      self.postMessage(inferNotice);

      const rgba = new Uint8ClampedArray(req.rgbaBuffer);
      const rawImage = new RawImage(rgba, req.width, req.height, 4);
      const rawResult = await pipe(rawImage);
      const output = Array.isArray(rawResult) ? rawResult[0] : rawResult;

      const normalized = normalizeDepthOutput(output);
      const depthBuffer = normalized.values.buffer as ArrayBuffer;

      const reply: DepthWorkerResponse = {
        id: req.id,
        type: 'result',
        width: normalized.width,
        height: normalized.height,
        depthBuffer,
        device,
      };
      self.postMessage(reply, [depthBuffer]);
    } catch (error) {
      const reply: DepthWorkerResponse = {
        id: req.id,
        type: 'error',
        message: error instanceof Error ? error.message : String(error),
      };
      self.postMessage(reply);
    }
  })();
});
