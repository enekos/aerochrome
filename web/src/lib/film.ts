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
const ENCODE_STEPS = 4096;

export type RGB = [number, number, number];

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

function tone(x: number): number {
  const lifted = x + SHADOW_LIFT * x * (1 - x) * (1 - x);
  const d = 2 * lifted - 1;
  return clamp01(lifted + CONTRAST * (lifted - 0.5) * (1 - d * d));
}

function linearToSrgb(c: number): number {
  return c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
}

const TO_DISPLAY = new Float32Array(ENCODE_STEPS + 1);
for (let i = 0; i <= ENCODE_STEPS; i++) {
  TO_DISPLAY[i] = tone(linearToSrgb(i / ENCODE_STEPS));
}

function encode(linear: number): number {
  const position = clamp01(linear) * ENCODE_STEPS;
  const index = Math.floor(position);
  const fraction = position - index;
  const a = TO_DISPLAY[index] ?? 0;
  const b = TO_DISPLAY[Math.min(index + 1, ENCODE_STEPS)] ?? 1;
  return Math.round((a + (b - a) * fraction) * 255);
}

/** Exact TypeScript port of film.blood. Alpha is deliberately left unchanged. */
export function developPixel(r: number, g: number, b: number): RGB {
  const rl = TO_LINEAR[r] ?? 0;
  const gl = TO_LINEAR[g] ?? 0;
  const bl = TO_LINEAR[b] ?? 0;
  let nir = NIR_FROM_RED * rl + NIR_FROM_GREEN * gl;
  let veg = 0;
  let hue = 0;
  let sat = 0;
  let pink = 1;

  if (r !== g || g !== b) {
    const hi = Math.max(r, g, b);
    const span = hi - Math.min(r, g, b);
    hue = hi === g ? 120 + 60 * (b - r) / span
      : hi === r ? 60 * (g - b) / span
        : 240 + 60 * (r - g) / span;
    sat = span / hi;
    veg = smooth(42, 60, hue) * (1 - smooth(155, 185, hue)) * smooth(0.06, 0.28, sat);
    pink = smooth(58, 125, hue);
    if (veg > 0) {
      const gain = NIR_GAIN - CONIFER_NIR_DROP * smooth(125, 180, hue);
      const x = gl * gain;
      const leafNir = x / (1 + NIR_SHOULDER * x);
      nir += (leafNir - nir) * veg;
    }
  }

  const sky = smooth(0.02, 0.2, bl - Math.max(rl, gl));
  nir *= 1 - SKY_NIR_ATTEN * sky;
  let outR = nir;
  let outG = rl * (1 - (VEG_RED_WARM + VEG_RED_PINK * pink) * veg);
  let outB = GREEN_TO_BLUE * gl + BLUE_LEAK * bl + SKY_BLUE_LEAK * bl * sky
    + (VEG_PINK * (1 + pink) - VEG_WARM_BLUE_DROP * (1 - pink)) * gl * veg;

  outR = outR * (1 - sky) + (0.1 * rl + 0.07 * bl) * sky;
  outG = outG * (1 - sky) + (0.3 * rl + 0.25 * gl + 0.1 * bl) * sky;
  outB = outB * (1 - sky) + (0.22 * gl + 0.6 * bl) * sky;

  const luma = 0.2126 * rl + 0.7152 * gl + 0.0722 * bl;
  const cloud = smooth(0, 0.1, bl - rl) * smooth(0.2, 0.65, luma)
    * (1 - smooth(0.06, 0.18, sat));
  outR *= 1 + CLOUD_TINT * cloud;
  outG *= 1 - 0.35 * CLOUD_TINT * cloud;
  outB *= 1 + 0.5 * CLOUD_TINT * cloud;

  const skin = smooth(8, 18, hue) * (1 - smooth(35, 50, hue))
    * smooth(0.08, 0.18, sat) * (1 - smooth(0.72, 0.95, sat));
  const keep = 0.9 * skin;
  outR = outR * (1 - keep) + rl * keep;
  outG = outG * (1 - keep) + (0.95 * gl + 0.05 * rl) * keep;
  outB = outB * (1 - keep) + (0.95 * bl + 0.05 * gl) * keep;

  return [encode(outR), encode(outG), encode(outB)];
}

export function developImage(data: Uint8ClampedArray): void {
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i] ?? 0;
    const g = data[i + 1] ?? 0;
    const b = data[i + 2] ?? 0;
    const rgb = developPixel(r, g, b);
    data[i] = rgb[0];
    data[i + 1] = rgb[1];
    data[i + 2] = rgb[2];
  }
}
