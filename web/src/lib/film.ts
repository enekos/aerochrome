import { classic, type Settings } from './settings';

// Spectral slope from blue (460 nm) through red (620 nm), extended to 800 nm.
const NIR_SLOPE = 0.85;
const NIR_WARM_LIMIT = 0.35;
const NIR_FLARE = 0.012;
const LEAF_GAIN = 4.4;
const LEAF_RED_ABSORPTION = 0.5;
const LEAF_BLUE = 0.92;
const LEAF_WARM_LOSS = 0.45;
const WARM_RED_LOSS = 0.44;
const CYAN_CROSSTALK = 0.3;
const GREEN_TO_BLUE = 0.85;
const CONIFER_DROP = 0.25;
const NATURAL_WARMTH = 0.025;
const SATURATION_FLOOR = 0.06;
const CONTRAST = 0.26;
const SHADOW_LIFT = 0.32;
const ENCODE_STEPS = 4096;
const MAP_EDGE = 1024;
const EDGE_TOLERANCE = 0.0008;
const MATERIALS = 3;
const TERMS = 4;

export type RGB = [number, number, number];

/** Affine models from encoded RGB to vegetation, natural color and NIR exponent. */
interface MaterialMap {
  width: number;
  height: number;
  step: number;
  models: Float32Array;
}

const TO_LINEAR = new Float32Array(256);
for (let i = 0; i < 256; i++) {
  const c = i / 255;
  TO_LINEAR[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

const TO_DISPLAY = new Float32Array(ENCODE_STEPS + 2);
for (let i = 0; i <= ENCODE_STEPS; i++) TO_DISPLAY[i] = 255 * tone(linearToSrgb(i / ENCODE_STEPS));
TO_DISPLAY[ENCODE_STEPS + 1] = TO_DISPLAY[ENCODE_STEPS]!;

function clamp01(x: number): number {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

function smooth(from: number, to: number, x: number): number {
  const t = clamp01((x - from) / (to - from));
  return t * t * (3 - 2 * t);
}

function srgbToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function linearToSrgb(c: number): number {
  return c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
}

function tone(x: number): number {
  const lifted = x + SHADOW_LIFT * x * (1 - x) * (1 - x);
  const d = 2 * lifted - 1;
  return clamp01(lifted + CONTRAST * (lifted - 0.5) * (1 - d * d));
}

function encode(linear: number): number {
  const pos = clamp01(linear) * ENCODE_STEPS;
  const i = Math.floor(pos);
  return TO_DISPLAY[i]! + (TO_DISPLAY[i + 1]! - TO_DISPLAY[i]!) * (pos - i);
}

function boxBlur(values: Float32Array, width: number, height: number, radius: number): Float32Array {
  const horizontal = new Float32Array(values.length);
  const output = new Float32Array(values.length);
  const prefix = new Float64Array(Math.max(width, height) + 1);
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) prefix[x + 1] = prefix[x]! + values[row + x]!;
    for (let x = 0; x < width; x++) {
      const from = Math.max(0, x - radius), to = Math.min(width, x + radius + 1);
      horizontal[row + x] = (prefix[to]! - prefix[from]!) / (to - from);
    }
  }
  const sums = new Float64Array(width);
  let from = 0, to = 0;
  for (let y = 0; y < height; y++) {
    for (; to < Math.min(height, y + radius + 1); to++) {
      for (let x = 0; x < width; x++) sums[x] = sums[x]! + horizontal[to * width + x]!;
    }
    for (; from < y - radius; from++) {
      for (let x = 0; x < width; x++) sums[x] = sums[x]! - horizontal[from * width + x]!;
    }
    for (let x = 0; x < width; x++) output[y * width + x] = sums[x]! / (to - from);
  }
  return output;
}

/** How steeply reflectance keeps rising (above 1) or falling (below 1) into the infrared. */
function nirExponent(red: number, blue: number): number {
  const slope = NIR_SLOPE * Math.log((red + NIR_FLARE) / (blue + NIR_FLARE));
  return slope <= 0 ? Math.exp(slope) : 1 + NIR_WARM_LIMIT * (1 - Math.exp(-slope / NIR_WARM_LIMIT));
}

function shrink(data: Uint8ClampedArray, width: number, height: number, step: number, mapWidth: number, mapHeight: number) {
  const planes = [0, 1, 2].map(() => new Float32Array(mapWidth * mapHeight));
  for (let my = 0; my < mapHeight; my++) {
    const y1 = Math.min(height, (my + 1) * step);
    for (let mx = 0; mx < mapWidth; mx++) {
      const x1 = Math.min(width, (mx + 1) * step);
      let r = 0, g = 0, b = 0, count = 0;
      for (let y = my * step; y < y1; y++) {
        for (let x = mx * step; x < x1; x++) {
          const p = (y * width + x) * 4;
          r += data[p]!; g += data[p + 1]!; b += data[p + 2]!;
          count += 255;
        }
      }
      const i = my * mapWidth + mx;
      planes[0]![i] = r / count;
      planes[1]![i] = g / count;
      planes[2]![i] = b / count;
    }
  }
  return planes as [Float32Array, Float32Array, Float32Array];
}

/** Classify each map cell by chromaticity, so a surface and its shadow agree. */
function classify(guide: [Float32Array, Float32Array, Float32Array], width: number, height: number, settings: Settings) {
  const count = width * height;
  const vegetation = new Float32Array(count);
  const natural = new Float32Array(count);
  const exponent = new Float32Array(count);
  const lips = new Float32Array(count);
  const minSat = settings.saturation / 100;
  for (let i = 0; i < count; i++) {
    const r = guide[0][i]!, g = guide[1][i]!, b = guide[2][i]!;
    const hi = Math.max(r, g, b), span = hi - Math.min(r, g, b);
    let hue = 0;
    if (span > 0) {
      if (hi === g) hue = 120 + 60 * (b - r) / span;
      else if (hi === r) hue = 60 * (g - b) / span;
      else hue = 240 + 60 * (r - g) / span;
    }
    const warm = hue > 180 ? hue - 360 : hue;
    const sat = span / (hi + SATURATION_FLOOR);
    vegetation[i] = smooth(settings.threshold - 8, settings.threshold + 16, hue) * (1 - smooth(150, 180, hue))
      * smooth(minSat, minSat + 0.2, sat) * (1 - CONIFER_DROP * smooth(125, 165, hue))
      * (1 - smooth(0.5, 0.82, hi - span));
    natural[i] = smooth(-85, -50, warm) * (1 - smooth(40, 56, warm)) * (1 - smooth(0.54, 0.84, sat));
    lips[i] = smooth(-36, -14, warm) * (1 - smooth(4, 16, warm)) * (1 - smooth(0.74, 0.9, sat));
    exponent[i] = nirExponent(srgbToLinear(r), srgbToLinear(b));
  }
  const support = boxBlur(natural, width, height, Math.max(3, Math.round(Math.min(width, height) * 0.06)));
  for (let i = 0; i < count; i++) natural[i] = Math.max(natural[i]!, lips[i]! * smooth(0.25, 0.65, support[i]!));
  return [vegetation, natural, exponent];
}

/**
 * Color guided filter (He, Sun and Tang). It removes compression blocks and
 * speckle from the material estimates while keeping them on photo edges. The
 * models are fitted on a bounded map and evaluated against full-size pixels.
 */
function mapMaterials(data: Uint8ClampedArray, imageWidth: number, imageHeight: number, settings: Settings): MaterialMap {
  const step = Math.ceil(Math.max(imageWidth, imageHeight) / MAP_EDGE);
  const width = Math.ceil(imageWidth / step), height = Math.ceil(imageHeight / step);
  const count = width * height;
  const guide = shrink(data, imageWidth, imageHeight, step, width, height);
  const radius = Math.max(1, Math.round(Math.max(width, height) * 0.005));
  const blur = (values: Float32Array) => boxBlur(values, width, height, radius);
  const blurProduct = (a: Float32Array, b: Float32Array) => {
    const product = new Float32Array(count);
    for (let i = 0; i < count; i++) product[i] = a[i]! * b[i]!;
    return blur(product);
  };
  const [r, g, b] = guide;
  const mr = blur(r), mg = blur(g), mb = blur(b);
  const rr = blurProduct(r, r), rg = blurProduct(r, g), rb = blurProduct(r, b);
  const gg = blurProduct(g, g), gb = blurProduct(g, b), bb = blurProduct(b, b);
  const models = new Float32Array(count * MATERIALS * TERMS);
  classify(guide, width, height, settings).forEach((material, m) => {
    const mean = blur(material);
    const pr = blurProduct(r, material), pg = blurProduct(g, material), pb = blurProduct(b, material);
    const terms = [0, 1, 2, 3].map(() => new Float32Array(count));
    for (let i = 0; i < count; i++) {
      const ir = mr[i]!, ig = mg[i]!, ib = mb[i]!, im = mean[i]!;
      const a = rr[i]! - ir * ir + EDGE_TOLERANCE, d = gg[i]! - ig * ig + EDGE_TOLERANCE, f = bb[i]! - ib * ib + EDGE_TOLERANCE;
      const v = rg[i]! - ir * ig, c = rb[i]! - ir * ib, e = gb[i]! - ig * ib;
      const x = pr[i]! - ir * im, y = pg[i]! - ig * im, z = pb[i]! - ib * im;
      const ca = d * f - e * e, cb = c * e - v * f, cc = v * e - c * d;
      const det = a * ca + v * cb + c * cc;
      const wr = (ca * x + cb * y + cc * z) / det;
      const wg = (cb * x + (a * f - c * c) * y + (v * c - a * e) * z) / det;
      const wb = (cc * x + (v * c - a * e) * y + (a * d - v * v) * z) / det;
      terms[0]![i] = wr;
      terms[1]![i] = wg;
      terms[2]![i] = wb;
      terms[3]![i] = im - wr * ir - wg * ig - wb * ib;
    }
    terms.forEach((term, t) => {
      const smoothed = blur(term);
      for (let i = 0; i < count; i++) models[i * MATERIALS * TERMS + m * TERMS + t] = smoothed[i]!;
    });
  });
  return { width, height, step, models };
}

/** TypeScript port of film.blood. Change both together. Alpha and image detail are preserved. */
export function developImage(data: Uint8ClampedArray, width: number, height: number, settings: Settings = classic): void {
  if (settings.strength === 0) return;
  const map = mapMaterials(data, width, height, settings);
  const size = MATERIALS * TERMS;
  const model = new Float32Array(size);
  const gain = LEAF_GAIN * (1 + 0.008 * settings.glow);
  const shift = settings.hue / 100;
  const depth = settings.sky / 100 * 0.65;
  const amount = settings.strength / 100;
  for (let y = 0; y < height; y++) {
    const fy = Math.min(map.height - 1, Math.max(0, (y + 0.5) / map.step - 0.5));
    const y0 = Math.floor(fy), ty = fy - y0;
    const top = y0 * map.width, bottom = Math.min(map.height - 1, y0 + 1) * map.width;
    for (let x = 0; x < width; x++) {
      const fx = Math.min(map.width - 1, Math.max(0, (x + 0.5) / map.step - 0.5));
      const x0 = Math.floor(fx), tx = fx - x0, x1 = Math.min(map.width - 1, x0 + 1);
      const w00 = (1 - tx) * (1 - ty), w10 = tx * (1 - ty), w01 = (1 - tx) * ty, w11 = tx * ty;
      const p00 = (top + x0) * size, p10 = (top + x1) * size, p01 = (bottom + x0) * size, p11 = (bottom + x1) * size;
      for (let k = 0; k < size; k++) {
        model[k] = map.models[p00 + k]! * w00 + map.models[p10 + k]! * w10
          + map.models[p01 + k]! * w01 + map.models[p11 + k]! * w11;
      }
      const p = (y * width + x) * 4;
      const r8 = data[p]!, g8 = data[p + 1]!, b8 = data[p + 2]!;
      const re = r8 / 255, ge = g8 / 255, be = b8 / 255;
      const vegetation = clamp01(model[0]! * re + model[1]! * ge + model[2]! * be + model[3]!);
      const natural = clamp01(model[4]! * re + model[5]! * ge + model[6]! * be + model[7]!);
      const exponent = Math.min(1 + NIR_WARM_LIMIT, Math.max(0.05, model[8]! * re + model[9]! * ge + model[10]! * be + model[11]!));

      const r = TO_LINEAR[r8]!, g = TO_LINEAR[g8]!, b = TO_LINEAR[b8]!;
      // Infrared exposure. Both curves approach white without clipping.
      const surface = 1 - Math.pow(1 - r, exponent);
      const leaf = Math.max(surface, 1 - Math.exp(-gain * g));
      let outR = surface + (leaf - surface) * vegetation;
      // Warm dyes print amber; cyan crosstalk keeps blue water from turning navy.
      const warmth = Math.max(0, exponent - 1) / NIR_WARM_LIMIT;
      const visible = r * (1 - WARM_RED_LOSS * warmth * (1 - r)) + CYAN_CROSSTALK * Math.max(0, Math.min(g, b) - r);
      let outG = visible + (r * (1 - LEAF_RED_ABSORPTION) - visible) * vegetation;
      let outB = GREEN_TO_BLUE * g + (1 - GREEN_TO_BLUE) * b;
      // Yellow-green leaves reflect more red, so they print scarlet, not magenta.
      const leafBlue = LEAF_BLUE * (g - LEAF_WARM_LOSS * Math.min(r, g));
      outB += (leafBlue - outB) * vegetation;

      const turn = shift * vegetation;
      outB += turn < 0 ? outB * turn * 0.95 : Math.max(0, outR - outB) * turn * 0.6;
      outG *= 1 - 0.55 * Math.abs(turn);
      const dim = 1 - depth * (1 - smooth(0.35, 0.85, exponent)) * (1 - vegetation);
      outR *= dim;
      outG *= dim;
      outB *= dim;

      outR += (r - outR) * natural;
      outG += (g + (r - g) * NATURAL_WARMTH - outG) * natural;
      outB += (b + (g - b) * NATURAL_WARMTH - outB) * natural;
      data[p] = Math.floor(r8 + (encode(outR) - r8) * amount + 0.5);
      data[p + 1] = Math.floor(g8 + (encode(outG) - g8) * amount + 0.5);
      data[p + 2] = Math.floor(b8 + (encode(outB) - b8) * amount + 0.5);
    }
  }
}

/** Develop one isolated pixel, without neighborhood context. */
export function developPixel(r: number, g: number, b: number, settings: Settings = classic): RGB {
  const data = new Uint8ClampedArray([r, g, b, 255]);
  developImage(data, 1, 1, settings);
  return [data[0]!, data[1]!, data[2]!];
}
