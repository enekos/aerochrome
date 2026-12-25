export const ACCEPT = 'image/jpeg,image/png,image/webp,image/gif,image/bmp,image/heic,image/heif,.jpg,.jpeg,.png,.webp,.gif,.bmp,.heic,.heif';

const JPEG_OUTPUT = new Set(['jpg', 'jpeg', 'heic', 'heif']);
const EXTENSIONS = new Set([...JPEG_OUTPUT, 'png', 'webp', 'gif', 'bmp']);
const TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/bmp', 'image/heic', 'image/heif']);

export function isSupported(file: File): boolean {
  return TYPES.has(file.type) || EXTENSIONS.has(fileExtension(file.name));
}

/** Only Safari decodes HEIC, so other browsers need a specific explanation. */
export function isHeic(name: string): boolean {
  return /\.hei[cf]$/i.test(name);
}

export function outputName(name: string): string {
  const stem = name.replace(/\.[^.]+$/, '');
  return `${stem}-aero.${outputType(name) === 'image/jpeg' ? 'jpg' : 'png'}`;
}

export function outputType(name: string): 'image/jpeg' | 'image/png' {
  return JPEG_OUTPUT.has(fileExtension(name)) ? 'image/jpeg' : 'image/png';
}

/** Photos from different folders can share a name; none may overwrite another. */
export function uniqueNames(names: string[]): string[] {
  const taken = new Set<string>();
  return names.map((name) => {
    const dot = name.lastIndexOf('.');
    let candidate = name;
    for (let n = 2; taken.has(candidate.toLowerCase()); n++) candidate = `${name.slice(0, dot)}-${n}${name.slice(dot)}`;
    taken.add(candidate.toLowerCase());
    return candidate;
  });
}

function fileExtension(name: string): string {
  return name.split('.').pop()?.toLowerCase() ?? '';
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
