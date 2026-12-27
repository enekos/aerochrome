export const classic = { hue: 0, glow: 0, strength: 100, threshold: 42, saturation: 6, sky: 0, pop: 60 };
export type Settings = Readonly<typeof classic>;

export const looks = [
  { name: 'Classic', settings: classic },
  { name: 'Scarlet', settings: { ...classic, hue: -78, glow: 12, sky: 15 } },
  { name: 'Magenta', settings: { ...classic, hue: 72, glow: 20, threshold: 40, sky: 30 } },
  { name: 'Soft', settings: { ...classic, strength: 70, pop: 20, glow: -12, saturation: 12, sky: -25 } }
];

export const basic = [
  { key: 'hue', label: 'Red to magenta', min: -100, max: 100 },
  { key: 'pop', label: 'Color pop', min: 0, max: 100 },
  { key: 'glow', label: 'Foliage glow', min: -100, max: 100 },
  { key: 'strength', label: 'Film strength', min: 0, max: 100 }
] as const;
export const advanced = [
  { key: 'threshold', label: 'Green threshold', min: 20, max: 100 },
  { key: 'saturation', label: 'Min. saturation', min: 0, max: 65 },
  { key: 'sky', label: 'Sky depth', min: -100, max: 100 }
] as const;
const controls = [...basic, ...advanced];

export function sameSettings(a: Settings, b: Settings) {
  return controls.every(({ key }) => a[key] === b[key]);
}
