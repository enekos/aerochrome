import { errorMessage } from '@enekos/osagai';
import { convertFile, type ConversionResult } from './converter';
import { outputName } from './formats';

interface PhotoBase {
  id: number;
  file: File;
  originalUrl: string;
}

export type Photo = PhotoBase & (
  | { status: 'queued' | 'processing' }
  | { status: 'done'; result: ConversionResult; resultUrl: string; outputName: string }
  | { status: 'error'; message: string }
);

export type DonePhoto = Extract<Photo, { status: 'done' }>;

/** The photos on the page, converted one at a time to bound peak memory. */
export class PhotoQueue {
  items = $state.raw<Photo[]>([]);
  selectedId = $state<number | null>(null);
  selected = $derived(this.items.find((photo) => photo.id === this.selectedId) ?? null);
  done = $derived(this.items.filter((photo): photo is DonePhoto => photo.status === 'done'));
  busy = $derived(this.items.some((photo) => photo.status === 'queued' || photo.status === 'processing'));

  #nextId = 0;
  #running = false;

  add(files: File[]) {
    const added = files.map((file): Photo => ({
      id: this.#nextId++, file, originalUrl: URL.createObjectURL(file), status: 'queued'
    }));
    if (added.length === 0) return;
    this.items = [...this.items, ...added];
    this.selectedId = added[0]!.id;
    void this.#run();
  }

  remove(id: number) {
    const index = this.items.findIndex((photo) => photo.id === id);
    if (index === -1) return;
    release(this.items[index]!);
    this.items = this.items.filter((photo) => photo.id !== id);
    if (this.selectedId === id) this.selectedId = (this.items[index] ?? this.items.at(-1))?.id ?? null;
  }

  clear() {
    this.items.forEach(release);
    this.items = [];
    this.selectedId = null;
  }

  async #run() {
    if (this.#running) return;
    this.#running = true;
    let next: Photo | undefined;
    while ((next = this.items.find((photo) => photo.status === 'queued'))) {
      const { id, file, originalUrl } = next;
      const base = { id, file, originalUrl };
      this.#replace({ ...base, status: 'processing' });
      try {
        const result = await convertFile(file);
        // The photo may have been removed while it was being converted.
        if (this.items.some((photo) => photo.id === id)) {
          this.#replace({
            ...base, status: 'done', result,
            resultUrl: URL.createObjectURL(result.blob), outputName: outputName(file.name)
          });
        }
      } catch (error) {
        this.#replace({ ...base, status: 'error', message: errorMessage(error) });
      }
    }
    this.#running = false;
  }

  #replace(photo: Photo) {
    this.items = this.items.map((current) => (current.id === photo.id ? photo : current));
  }
}

function release(photo: Photo) {
  URL.revokeObjectURL(photo.originalUrl);
  if (photo.status === 'done') URL.revokeObjectURL(photo.resultUrl);
}
