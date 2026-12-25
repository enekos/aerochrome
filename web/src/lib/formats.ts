export const ACCEPT = 'image/jpeg,image/png,image/webp,image/gif,image/bmp,.jpg,.jpeg,.png,.webp,.gif,.bmp';

const EXTENSIONS: Record<string, true> = { jpg: true, jpeg: true, png: true, webp: true, gif: true, bmp: true };
const TYPES: Record<string, true> = {
  'image/jpeg': true,
  'image/png': true,
  'image/webp': true,
  'image/gif': true,
  'image/bmp': true
};

export function isSupported(file: File): boolean {
  return TYPES[file.type] === true || EXTENSIONS[fileExtension(file.name)] === true;
}

export function outputName(name: string): string {
  const stem = name.replace(/\.[^.]+$/, '');
  const extension = fileExtension(name);
  return `${stem}-aero.${extension === 'jpg' || extension === 'jpeg' ? 'jpg' : 'png'}`;
}

export function outputType(name: string): 'image/jpeg' | 'image/png' {
  const extension = fileExtension(name);
  return extension === 'jpg' || extension === 'jpeg' ? 'image/jpeg' : 'image/png';
}

function fileExtension(name: string): string {
  return name.split('.').pop()?.toLowerCase() ?? '';
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
