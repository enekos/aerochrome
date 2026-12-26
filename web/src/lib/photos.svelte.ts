import { errorMessage } from '@enekos/osagai';
import { convertFile, type ConversionResult } from './converter';
import { outputName } from './formats';
import { classic, sameSettings, type Settings } from './settings';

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

type DonePhoto = Extract<Photo, { status: 'done' }>;

/** Full-size exports run one at a time. The preview updates independently. */
export class PhotoQueue {
  items = $state.raw<Photo[]>([]);
  selectedId = $state<number | null>(null);
  selected = $derived(this.items.find((photo) => photo.id === this.selectedId) ?? null);
  done = $derived(this.items.filter((photo): photo is DonePhoto => photo.status === 'done'));
  busy = $derived(this.items.some((photo) => photo.status === 'queued' || photo.status === 'processing'));
  settings = $state.raw<Settings>(classic);

  #nextId = 0;
  #active: AbortController | undefined;
  #timer: ReturnType<typeof setTimeout> | undefined;

  adjust(settings: Settings) {
    if (sameSettings(this.settings, settings)) return;
    this.settings = settings;
    if (!this.items.length) return;
    this.#active?.abort();
    this.items = this.items.map((photo) => {
      if (photo.status === 'done') URL.revokeObjectURL(photo.resultUrl);
      const { id, file, originalUrl } = photo;
      return { id, file, originalUrl, status: 'queued' };
    });
    // Coalesce the stream of changes from a slider.
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => {
      this.#timer = undefined;
      void this.#run();
    }, 320);
  }

  add(files: File[]) {
    const added = files.map((file): Photo => ({
      id: this.#nextId++, file, originalUrl: URL.createObjectURL(file), status: 'queued'
    }));
    if (!added[0]) return;
    this.items = [...this.items, ...added];
    this.selectedId = added[0].id;
    void this.#run();
  }

  remove(id: number) {
    const index = this.items.findIndex((photo) => photo.id === id);
    const photo = this.items[index];
    if (!photo) return;
    if (photo.status === 'processing') this.#active?.abort();
    release(photo);
    this.items = this.items.filter((photo) => photo.id !== id);
    if (this.selectedId === id) this.selectedId = (this.items[index] ?? this.items.at(-1))?.id ?? null;
  }

  clear() {
    this.#active?.abort();
    clearTimeout(this.#timer);
    this.#timer = undefined;
    this.items.forEach(release);
    this.items = [];
    this.selectedId = null;
  }

  async #run() {
    if (this.#active) return;
    while (!this.#timer) {
      const next = this.selected?.status === 'queued'
        ? this.selected
        : this.items.find((photo) => photo.status === 'queued');
      if (!next) return;
      const { id, file, originalUrl } = next;
      const base = { id, file, originalUrl };
      const job = new AbortController();
      this.#active = job;
      this.#replace({ ...base, status: 'processing' });
      try {
        const result = await convertFile({ file, settings: this.settings }, job.signal);
        if (!job.signal.aborted) {
          this.#replace({
            ...base, status: 'done', result,
            resultUrl: URL.createObjectURL(result.blob), outputName: outputName(file.name)
          });
        }
      } catch (error) {
        if (!job.signal.aborted) this.#replace({ ...base, status: 'error', message: errorMessage(error) });
      } finally {
        this.#active = undefined;
      }
    }
  }

  #replace(photo: Photo) {
    this.items = this.items.map((current) => (current.id === photo.id ? photo : current));
  }
}

function release(photo: Photo) {
  URL.revokeObjectURL(photo.originalUrl);
  if (photo.status === 'done') URL.revokeObjectURL(photo.resultUrl);
}
