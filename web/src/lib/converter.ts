import type { Settings } from './settings';

export interface ConversionRequest {
  file: File;
  maxEdge?: number;
  settings: Settings;
}

export interface ConversionResult {
  blob: Blob;
  width: number;
  height: number;
}

type WorkerResponse =
  | { ok: true; result: ConversionResult }
  | { ok: false; message: string };

export async function convertFile(request: ConversionRequest, signal: AbortSignal): Promise<ConversionResult> {
  const worker = new Worker(new URL('./converter.worker.ts', import.meta.url), { type: 'module' });
  const { promise, resolve, reject } = Promise.withResolvers<ConversionResult>();
  const cancel = () => reject(signal.reason);
  try {
    signal.throwIfAborted();
    signal.addEventListener('abort', cancel);
    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const response = event.data;
      if (response.ok) resolve(response.result);
      else reject(new Error(response.message));
    };
    worker.onerror = (event) => reject(new Error(event.message || 'The image converter stopped unexpectedly.'));
    worker.postMessage(request);
    return await promise;
  } finally {
    signal.removeEventListener('abort', cancel);
    worker.terminate();
  }
}
