import { describe, expect, it } from 'vitest';
import { isSupported, outputName, outputType, uniqueNames } from '../src/lib/formats';

describe('photo formats', () => {
  it('keeps JPEG and HEIC as JPEG and turns the rest into PNG', () => {
    expect(outputName('trip.day1.JPG')).toBe('trip.day1-aero.jpg');
    expect(outputName('IMG_1.HEIC')).toBe('IMG_1-aero.jpg');
    expect(outputType('IMG_1.HEIC')).toBe('image/jpeg');
    expect(outputName('scan.webp')).toBe('scan-aero.png');
  });

  it('accepts a photo by type or by extension', () => {
    expect(isSupported(new File([], 'IMG_1.HEIC'))).toBe(true);
    expect(isSupported(new File([], 'pasted', { type: 'image/png' }))).toBe(true);
    expect(isSupported(new File([], 'raw.CR3'))).toBe(false);
  });

  it('never gives two photos the same name, including generated ones', () => {
    expect(uniqueNames(['a.jpg', 'A.jpg', 'a-2.jpg', 'a.jpg'])).toEqual(['a.jpg', 'A-2.jpg', 'a-2-2.jpg', 'a-3.jpg']);
  });
});
