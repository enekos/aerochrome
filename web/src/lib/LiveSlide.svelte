<script lang="ts">
  import { onDestroy, untrack } from 'svelte';
  import { toast } from '@enekos/osagai';
  import { convertFile } from './converter';
  import { classic, sameSettings, type Settings } from './settings';
  import { formatBytes } from './formats';
  import type { Photo } from './photos.svelte';
  import Slide from './Slide.svelte';
  import exampleOriginal from './assets/meadow-original.webp';
  import exampleDeveloped from './assets/meadow-aerochrome.webp';

  let { photo, settings }: { photo: Photo | null; settings: Settings } = $props();
  const file = $derived(photo?.file);
  const finished = $derived(photo?.status === 'done' ? photo.result : null);
  const failed = $derived(photo?.status === 'error');
  const useExample = $derived(!photo && sameSettings(settings, classic));
  let preview = $state<string>();
  let updating = $state(false);
  let sample: File | undefined;

  // Keep the last comparison visible while editing, even if its download
  // has been invalidated. Only the queue owns downloadable object URLs.
  function show(blob?: Blob) {
    if (preview) URL.revokeObjectURL(preview);
    preview = blob && URL.createObjectURL(blob);
  }

  async function render(source: File | undefined, options: Settings, signal: AbortSignal) {
    try {
      if (!source && !sample) {
        const response = await fetch(exampleOriginal, { signal });
        sample = new File([await response.blob()], 'meadow.webp', { type: 'image/webp' });
      }
      const input = source ?? sample;
      if (!input || signal.aborted) return;
      const result = await convertFile({ file: input, settings: options, maxEdge: 800 }, signal);
      if (!signal.aborted) show(result.blob);
    } catch (error) {
      // The queue reports unreadable user files with the full-size result.
      if (!signal.aborted && !source) toast.error(error);
    } finally {
      if (!signal.aborted) updating = false;
    }
  }

  $effect(() => {
    const source = file;
    const options = settings;
    if (finished || failed || useExample) {
      updating = false;
      const result = finished;
      untrack(() => show(result?.blob));
      return;
    }
    const job = new AbortController();
    updating = true;
    const timer = setTimeout(() => void render(source, options, job.signal), 65);
    return () => {
      clearTimeout(timer);
      job.abort();
    };
  });

  onDestroy(() => show());
</script>

<Slide
  title={file?.name ?? 'Example: a meadow in the Alps'}
  original={photo?.originalUrl ?? exampleOriginal}
  developed={preview ?? (!photo ? exampleDeveloped : undefined)}
  detail={finished
    ? `${finished.width} × ${finished.height}, ${formatBytes(finished.blob.size)}`
    : failed ? 'Not converted' : updating ? 'Updating…' : undefined}
  pending={!preview && photo && !failed ? 'developing' : undefined}
  problem={failed ? problem : undefined}
/>

{#snippet problem()}
  {#if photo?.status === 'error'}<p class="problem-text">{photo.message}</p>{/if}
{/snippet}
