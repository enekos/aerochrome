import { developImage } from './film';
import { outputType } from './formats';

interface ConversionResult {
  blob: Blob;
  width: number;
  height: number;
}

self.onmessage = async (event: MessageEvent<File>) => {
  const file = event.data;
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('Canvas is unavailable in this browser.');
    context.drawImage(bitmap, 0, 0);
    bitmap.close();

    const image = context.getImageData(0, 0, canvas.width, canvas.height);
    developImage(image.data, image.width, image.height);
    context.putImageData(image, 0, 0);
    const type = outputType(file.name);
    const blob = type === 'image/jpeg'
      ? await canvas.convertToBlob({ type, quality: 0.93 })
      : await canvas.convertToBlob({ type });
    const result: ConversionResult = { blob, width: canvas.width, height: canvas.height };
    self.postMessage({ ok: true, result });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'This image could not be decoded.';
    self.postMessage({ ok: false, message });
  }
};
