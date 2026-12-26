import { classic, type Settings } from './settings';

const NIR_GAIN = 3.7;
const CONIFER_NIR_DROP = 0.75;
const NIR_SHOULDER = 0.3;
const VEG_RED_WARM = 0.42;
const VEG_RED_PINK = 0.28;
const VEG_PINK = 0.2;
const VEG_WARM_BLUE_DROP = 0.3;
const SKY_NIR_ATTEN = 0.75;
const SKY_BLUE_LEAK = 0.03;
const CLOUD_TINT = 0.28;
const GREEN_TO_BLUE = 0.85;
const BLUE_LEAK = 0.15;
const NIR_FROM_RED = 0.45;
const NIR_FROM_GREEN = 0.55;
const CONTRAST = 0.32;
const SHADOW_LIFT = 0.5;
const SKIN_CONTRAST = 0.12;
const SKIN_SHADOW_LIFT = 0.5;
const SKIN_WARM = 0.025;
const ENCODE_STEPS = 4096;

export type RGB = [number, number, number];

interface ColorInfo {
  hue: number;
  sat: number;
  luma: number;
  r: number;
  g: number;
  b: number;
}

const TO_LINEAR = new Float32Array(256);
for (let i = 0; i < 256; i++) {
  const c = i / 255;
  TO_LINEAR[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function clamp01(x: number): number {
  return Math.min(1, Math.max(0, x));
}

function smooth(from: number, to: number, x: number): number {
  const t = clamp01((x - from) / (to - from));
  return t * t * (3 - 2 * t);
}

function tone(x: number, amount: number, lift: number): number {
  const lifted = x + lift * x * (1 - x) * (1 - x);
  const d = 2 * lifted - 1;
  return clamp01(lifted + amount * (lifted - 0.5) * (1 - d * d));
}

function linearToSrgb(c: number): number {
  return c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
}

function displayTable(amount: number, lift: number): Float32Array {
  const table = new Float32Array(ENCODE_STEPS + 1);
  for (let i = 0; i <= ENCODE_STEPS; i++) table[i] = tone(linearToSrgb(i / ENCODE_STEPS), amount, lift);
  return table;
}

const TO_DISPLAY = displayTable(CONTRAST, SHADOW_LIFT);
const TO_SKIN_DISPLAY = displayTable(SKIN_CONTRAST, SKIN_SHADOW_LIFT);

function encode(linear: number, table: Float32Array): number {
  const pos = clamp01(linear) * ENCODE_STEPS;
  const i = Math.min(Math.floor(pos), ENCODE_STEPS - 1);
  const t = pos - i;
  return Math.round((table[i]! * (1 - t) + table[i + 1]! * t) * 255);
}

function colorInfo(r: number, g: number, b: number): ColorInfo {
  const rf = r / 255, gf = g / 255, bf = b / 255;
  const hi = Math.max(r, g, b), lo = Math.min(r, g, b), span = hi - lo;
  let hue = 0;
  if (span > 0) {
    if (hi === g) hue = 120 + 60 * (b - r) / span;
    else if (hi === r) hue = 60 * (g - b) / span;
    else hue = 240 + 60 * (r - g) / span;
    if (hue < 0) hue += 360;
  }
  return {
    hue,
    sat: hi === 0 ? 0 : span / hi,
    luma: 0.2126 * TO_LINEAR[r]! + 0.7152 * TO_LINEAR[g]! + 0.0722 * TO_LINEAR[b]!,
    r: rf, g: gf, b: bf,
  };
}

function skinSeed(c: ColorInfo): number {
  const hue = c.hue > 300 ? c.hue - 360 : c.hue;
  const warm = smooth(-12, 2, hue) * (1 - smooth(48, 60, hue))
    * smooth(0.025, 0.075, c.sat) * (1 - smooth(0.68, 0.82, c.sat))
    * smooth(0.008, 0.035, c.luma) * smooth(-0.045, 0.005, c.r - c.g);
  const cool = smooth(265, 285, c.hue) * (1 - smooth(345, 358, c.hue))
    * smooth(0.025, 0.075, c.sat) * (1 - smooth(0.35, 0.55, c.sat))
    * smooth(0.04, 0.12, c.luma) * smooth(-0.015, 0.02, c.r - c.b);
  return Math.max(warm, cool);
}

function boxBlur(values: Float32Array, width: number, height: number, radius: number): Float32Array {
  const horizontal = new Float32Array(values.length);
  const output = new Float32Array(values.length);
  const prefix = new Float32Array(Math.max(width, height) + 1);
  for (let y = 0; y < height; y++) {
    prefix[0] = 0;
    for (let x = 0; x < width; x++) prefix[x + 1] = prefix[x]! + values[y * width + x]!;
    for (let x = 0; x < width; x++) {
      const from = Math.max(0, x - radius), to = Math.min(width, x + radius + 1);
      horizontal[y * width + x] = (prefix[to]! - prefix[from]!) / (to - from);
    }
  }
  for (let x = 0; x < width; x++) {
    prefix[0] = 0;
    for (let y = 0; y < height; y++) prefix[y + 1] = prefix[y]! + horizontal[y * width + x]!;
    for (let y = 0; y < height; y++) {
      const from = Math.max(0, y - radius), to = Math.min(height, y + radius + 1);
      output[y * width + x] = (prefix[to]! - prefix[from]!) / (to - from);
    }
  }
  return output;
}

function spatialSkin(pixels: Uint8ClampedArray, width: number, height: number): Float32Array {
  const seeds = new Float32Array(width * height);
  for (let i = 0, p = 0; i < seeds.length; i++, p += 4) seeds[i] = skinSeed(colorInfo(pixels[p]!, pixels[p + 1]!, pixels[p + 2]!));
  const short = Math.min(width, height);
  const support = boxBlur(seeds, width, height, Math.max(2, Math.floor(short * 18 / 1000)));
  const lipSupport = boxBlur(seeds, width, height, Math.max(6, Math.floor(short * 90 / 1000)));
  for (let i = 0, p = 0; i < seeds.length; i++, p += 4) {
    const c = colorInfo(pixels[p]!, pixels[p + 1]!, pixels[p + 2]!);
    const hue = c.hue > 300 ? c.hue - 360 : c.hue;
    const broad = smooth(-20, -8, hue) * (1 - smooth(52, 66, hue))
      * smooth(0.018, 0.05, c.sat) * (1 - smooth(0.94, 0.995, c.sat))
      * smooth(0.008, 0.035, c.luma) * smooth(-0.12, -0.025, c.r - c.g)
      * smooth(-0.10, 0.02, c.b - c.g);
    const lip = smooth(-32, -12, hue) * (1 - smooth(2, 14, hue))
      * smooth(0.16, 0.38, c.sat) * (1 - smooth(0.65, 0.85, c.sat));
    seeds[i] = Math.max(seeds[i]!, broad * smooth(0.055, 0.32, support[i]!), lip * smooth(0.001, 0.04, lipSupport[i]!));
  }
  return seeds;
}

function developWithSkin(r: number, g: number, b: number, settings: Settings, skinAmount = -1): RGB {
  const rl = TO_LINEAR[r]!, gl = TO_LINEAR[g]!, bl = TO_LINEAR[b]!;
  const c = colorInfo(r, g, b);
  const minSat = settings.saturation / 100;
  const veg = smooth(settings.threshold, settings.threshold + 18, c.hue)
    * (1 - smooth(155, 185, c.hue)) * smooth(minSat, minSat + 0.22, c.sat);
  const pink = smooth(58, 125, c.hue);
  const gain = NIR_GAIN - CONIFER_NIR_DROP * smooth(125, 180, c.hue);
  const x = gl * gain * (1 + 0.008 * settings.glow);
  const leafNir = x / (1 + NIR_SHOULDER * x);
  const baseNir = NIR_FROM_RED * rl + NIR_FROM_GREEN * gl;
  const sky = smooth(0.02, 0.20, bl - Math.max(rl, gl));
  let nir = baseNir + (leafNir - baseNir) * veg;
  nir *= 1 - SKY_NIR_ATTEN * sky;
  let outR = nir;
  let outG = rl * (1 - (VEG_RED_WARM + VEG_RED_PINK * pink) * veg);
  let outB = GREEN_TO_BLUE * gl + BLUE_LEAK * bl + SKY_BLUE_LEAK * bl * sky
    + (VEG_PINK * (1 + pink) - VEG_WARM_BLUE_DROP * (1 - pink)) * gl * veg;
  outR = outR * (1 - sky) + (0.10 * rl + 0.07 * bl) * sky;
  outG = outG * (1 - sky) + (0.30 * rl + 0.25 * gl + 0.10 * bl) * sky;
  outB = outB * (1 - sky) + (0.22 * gl + 0.60 * bl) * sky;
  // Shift only the simulated leaf dyes. Apply this before the skin and
  // neutral blends so a portrait in front of trees keeps its protection.
  const shift = settings.hue / 100 * veg * (1 - sky);
  outB += shift < 0 ? outB * shift * 0.95 : Math.max(0, outR - outB) * shift * 0.95;
  outG *= 1 - 0.55 * Math.abs(shift);
  const depth = 1 - settings.sky / 100 * sky * 0.65;
  outR *= depth;
  outG *= depth;
  outB *= depth;
  const cloud = smooth(0, 0.10, bl - rl) * smooth(0.20, 0.65, c.luma) * (1 - smooth(0.06, 0.18, c.sat));
  outR *= 1 + CLOUD_TINT * cloud;
  outG *= 1 - 0.35 * CLOUD_TINT * cloud;
  outB *= 1 + 0.50 * CLOUD_TINT * cloud;

  const skin = skinAmount < 0 ? skinSeed(c) : skinAmount;
  const olive = smooth(30, 42, c.hue) * (1 - smooth(58, 72, c.hue)) * skin;
  const sr = rl * (1 + SKIN_WARM * 0.4 + 0.25 * olive);
  const sg = gl * (1 - SKIN_WARM - 0.12 * olive) + rl * SKIN_WARM;
  const sb = bl * (1 - SKIN_WARM + 0.15 * olive) + gl * SKIN_WARM * 0.7 + rl * SKIN_WARM * 0.3;
  const ro = Math.round(encode(outR, TO_DISPLAY) * (1 - skin) + encode(sr, TO_SKIN_DISPLAY) * skin);
  const go = Math.round(encode(outG, TO_DISPLAY) * (1 - skin) + encode(sg, TO_SKIN_DISPLAY) * skin);
  const bo = Math.round(encode(outB, TO_DISPLAY) * (1 - skin) + encode(sb, TO_SKIN_DISPLAY) * skin);
  const neutral = (1 - smooth(0.045, 0.06, c.sat)) * smooth(0.25, 0.55, c.luma) * (1 - sky);
  const amount = settings.strength / 100;
  return [
    blend(r, Math.round(ro * (1 - neutral) + encode(rl, TO_DISPLAY) * neutral), amount),
    blend(g, Math.round(go * (1 - neutral) + encode(gl, TO_DISPLAY) * neutral), amount),
    blend(b, Math.round(bo * (1 - neutral) + encode(bl, TO_DISPLAY) * neutral), amount),
  ];
}

function blend(original: number, developed: number, amount: number) {
  return Math.round(original * (1 - amount) + developed * amount);
}

/** Develop one isolated pixel, without neighborhood context. */
export function developPixel(r: number, g: number, b: number, settings: Settings = classic): RGB {
  return developWithSkin(r, g, b, settings);
}

/** Exact TypeScript port of film.blood. Alpha and image detail are preserved. */
export function developImage(data: Uint8ClampedArray, width: number, height: number, settings: Settings = classic): void {
  if (settings.strength === 0) return;
  const skin = spatialSkin(data, width, height);
  for (let i = 0, p = 0; i < skin.length; i++, p += 4) {
    const [r, g, b] = developWithSkin(data[p]!, data[p + 1]!, data[p + 2]!, settings, skin[i]!);
    data[p] = r;
    data[p + 1] = g;
    data[p + 2] = b;
  }
}
