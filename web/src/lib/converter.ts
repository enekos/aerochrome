export interface ConversionResult {
  blob: Blob;
  width: number;
  height: number;
}

type WorkerResponse =
  | { ok: true; result: ConversionResult }
  | { ok: false; message: string };

/** One worker per image keeps peak memory bounded; the page serializes batches. */
export function convertFile(file: File): Promise<ConversionResult> {
  const { promise, resolve, reject } = Promise.withResolvers<ConversionResult>();
  const worker = new Worker(new URL('./converter.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
    const response = event.data;
    worker.terminate();
    if (response.ok) resolve(response.result);
    else reject(new Error(response.message));
  };
  worker.onerror = (event) => {
    worker.terminate();
    reject(new Error(event.message || 'The image converter stopped unexpectedly.'));
  };
  worker.postMessage(file);
  return promise;
}
