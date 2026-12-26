import { developImage } from './film';
import type { ConversionRequest, ConversionResult } from './converter';
import { isHeic, outputType } from './formats';

async function decode(file: File): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error(isHeic(file.name)
      ? 'This browser can’t open HEIC photos. Open this page in Safari, or export the photo as JPEG first.'
      : 'This file can’t be read as a photo. It may be damaged or only partly downloaded.');
  }
}

self.onmessage = async (event: MessageEvent<ConversionRequest>) => {
  const { file, settings, maxEdge } = event.data;
  try {
    const bitmap = await decode(file);
    const scale = maxEdge ? Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height)) : 1;
    const canvas = new OffscreenCanvas(
      Math.max(1, Math.round(bitmap.width * scale)), Math.max(1, Math.round(bitmap.height * scale))
    );
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('Canvas is unavailable in this browser.');
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();

    const image = context.getImageData(0, 0, canvas.width, canvas.height);
    developImage(image.data, image.width, image.height, settings);
    context.putImageData(image, 0, 0);
    const type = outputType(file.name);
    const blob = type === 'image/jpeg'
      ? await canvas.convertToBlob({ type, quality: 0.93 })
      : await canvas.convertToBlob({ type });
    const result: ConversionResult = { blob, width: canvas.width, height: canvas.height };
    self.postMessage({ ok: true, result });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'This photo could not be converted.';
    self.postMessage({ ok: false, message });
  }
};
