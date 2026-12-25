<script lang="ts">
  import { onDestroy } from 'svelte';
  import { Button, toast } from '@enekos/osagai';
  import { downloadZip } from 'client-zip';
  import Slide from '$lib/Slide.svelte';
  import { ACCEPT, formatBytes, isSupported, uniqueNames } from '$lib/formats';
  import { PhotoQueue } from '$lib/photos.svelte';
  import exampleOriginal from '$lib/assets/meadow-original.webp';
  import exampleDeveloped from '$lib/assets/meadow-aerochrome.webp';

  // Link previews need absolute addresses.
  const SITE = 'https://aerochrome.pages.dev/';
  const TITLE = 'Aerochrome: infrared film colors for your photos';
  const DESCRIPTION = 'Turn green leaves pink, like Kodak Aerochrome infrared film. Free, and your photos stay on your device.';
  const REPOSITORY = 'https://github.com/enekos/aerochrome';
  const photos = new PhotoQueue();
  const current = $derived(photos.selected);

  let picker = $state<HTMLInputElement>();
  let dropping = $state(false);
  let zipping = $state(false);

  const summary = $derived.by(() => {
    if (photos.busy) {
      const position = photos.items.findIndex((photo) => photo.status === 'processing') + 1;
      return photos.items.length === 1 ? 'Developing your photo' : `Developing ${position} of ${photos.items.length}`;
    }
    const failed = photos.items.length - photos.done.length;
    const ready = photos.done.length === 1 ? '1 photo ready' : `${photos.done.length} photos ready`;
    return failed > 0 ? `${ready}, ${failed} failed` : ready;
  });

  function addFiles(files: File[]) {
    const supported = files.filter(isSupported);
    const skipped = files.length - supported.length;
    if (skipped > 0) {
      toast.error(`${skipped === 1 ? '1 file' : `${skipped} files`} skipped. Use JPEG, PNG, WebP, GIF, BMP or HEIC.`);
    }
    photos.add(supported);
  }

  function pick(event: Event & { currentTarget: HTMLInputElement }) {
    addFiles([...(event.currentTarget.files ?? [])]);
    event.currentTarget.value = '';
  }

  function dragOver(event: DragEvent) {
    if (!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    dropping = true;
  }

  function drop(event: DragEvent) {
    if (!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    dropping = false;
    addFiles([...event.dataTransfer.files]);
  }

  function paste(event: ClipboardEvent) {
    const files = [...(event.clipboardData?.files ?? [])];
    if (files.length > 0) addFiles(files);
  }

  async function downloadAll() {
    zipping = true;
    try {
      const done = photos.done;
      const names = uniqueNames(done.map((photo) => photo.outputName));
      const archive = await downloadZip(done.map((photo, i) => ({ name: names[i]!, input: photo.result.blob }))).blob();
      const url = URL.createObjectURL(archive);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'aerochrome.zip';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (error) {
      toast.error(error);
    } finally {
      zipping = false;
    }
  }

  onDestroy(() => photos.clear());
</script>

<svelte:head>
  <title>{TITLE}</title>
  <meta name="description" content={DESCRIPTION} />
  <link rel="canonical" href={SITE} />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="Aerochrome" />
  <meta property="og:url" content={SITE} />
  <meta property="og:title" content={TITLE} />
  <meta property="og:description" content={DESCRIPTION} />
  <meta property="og:image" content={`${SITE}share.jpg`} />
  <meta property="og:image:type" content="image/jpeg" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:image:alt" content="A slide of an alpine meadow. The left side is green, and on the right the grass and a large tree are bright pink." />
  <meta name="twitter:card" content="summary_large_image" />
</svelte:head>

<svelte:window
  ondragover={dragOver}
  ondragleave={(event) => { if (!event.relatedTarget) dropping = false; }}
  ondrop={drop}
  onpaste={paste}
/>

<input class="sr-only" type="file" accept={ACCEPT} multiple tabindex="-1" aria-hidden="true" bind:this={picker} onchange={pick} />

<div class="page">
  <header>
    <span class="name">Aerochrome</span>
    <nav aria-label="Main">
      <a href="#history">History</a>
      <a href="#other-ways">Lightroom</a>
      <a href={REPOSITORY}>GitHub</a>
    </nav>
  </header>

  <main>
    <section class={['bench', { working: current }]} aria-label="Convert photos">
      <div class="controls">
        {#if current}
          <h1 class="sr-only">Your photos</h1>
          <p class="summary" role="status">{summary}</p>
          {#if current.status === 'done'}
            <Button flat block variant="primary" href={current.resultUrl} download={current.outputName}>Download photo</Button>
          {:else}
            <Button flat block variant="primary" disabled loading={current.status === 'processing'}>{current.status === 'processing' ? 'Developing…' : 'Download photo'}</Button>
          {/if}
          {#if photos.items.length > 1}
            <Button flat block loading={zipping} disabled={photos.busy || photos.done.length === 0} onclick={downloadAll}>Download all as ZIP</Button>
          {/if}
          <Button flat block onclick={() => picker?.click()}>Add photos</Button>
          <div class="minor">
            <button type="button" onclick={() => photos.remove(current.id)}>Remove this photo</button>
            {#if photos.items.length > 1}<button type="button" onclick={() => photos.clear()}>Remove all</button>{/if}
          </div>
        {:else}
          <h1>Infrared film colors for your photos</h1>
          <p class="intro">Kodak Aerochrome was a film that turned green leaves pink. Choose a photo to see it that way.</p>
          <Button flat block variant="primary" onclick={() => picker?.click()}>Choose photos</Button>
          <p class="hint pointer-only">You can also drop or paste them here.</p>
          <p class="hint">Photos stay on your device.</p>
        {/if}
      </div>

      <div class="viewer">
        {#if current}
          {#key current.id}
            <Slide
              title={current.file.name}
              detail={current.status === 'done'
                ? `${current.result.width} × ${current.result.height}, ${formatBytes(current.result.blob.size)}`
                : current.status === 'error' ? 'Not converted' : undefined}
              original={current.originalUrl}
              developed={current.status === 'done' ? current.resultUrl : undefined}
              pending={current.status === 'processing' ? 'developing' : current.status === 'queued' ? 'waiting' : undefined}
              problem={current.status === 'error' ? problem : undefined}
            />
          {/key}
          {#if photos.items.length > 1}
            <ul class="strip" aria-label="All photos">
              {#each photos.items as photo (photo.id)}
                <li>
                  <button
                    type="button" class={['thumb', photo.status]}
                    aria-current={photo.id === current.id ? 'true' : undefined}
                    aria-label={photo.status === 'error' ? `${photo.file.name}, not converted` : photo.file.name}
                    onclick={() => (photos.selectedId = photo.id)}
                  >
                    {#if photo.status === 'error'}<span class="failed" aria-hidden="true">!</span>
                    {:else}<img src={photo.status === 'done' ? photo.resultUrl : photo.originalUrl} alt="" />{/if}
                  </button>
                </li>
              {/each}
            </ul>
          {/if}
        {:else}
          <Slide title="Example: a meadow in the Alps" original={exampleOriginal} developed={exampleDeveloped} />
        {/if}
      </div>
    </section>

    <section class="notes" aria-label="About">
      <div>
        <h2>How good is it?</h2>
        <p>Real Aerochrome recorded infrared light, which a normal photo doesn’t contain. This is an estimate based on color. It works best on green summer landscapes in daylight. Green paint can turn pink too, and pale skies can come out uneven.</p>
      </div>
      <div>
        <h2>What do I get?</h2>
        <p>A new photo at full size. JPEG and HEIC become JPEG, and everything else becomes PNG. The date, camera details and location are left out of the new file. HEIC photos only open in Safari.</p>
      </div>
      <div id="other-ways">
        <h2>Lightroom and terminal</h2>
        <p>There is a <a href={`${REPOSITORY}#lightroom-classic`}>plug-in for Lightroom Classic</a> and a <a href={`${REPOSITORY}#use-the-cli`}>command for the terminal</a> on macOS, Windows and Linux.</p>
      </div>
    </section>

    <section class="history" id="history" aria-labelledby="history-title">
      <div class="film">
        <h2 id="history-title">The history of Aerochrome</h2>
        <p>The film recorded light we can’t see, then printed every color as a different one. Leaves reflect a lot of infrared, so they came out red and pink.</p>
        <table>
          <thead><tr><th scope="col">In front of the camera</th><th scope="col">On the film</th></tr></thead>
          <tbody>
            <tr><td><i class="infrared"></i>Infrared</td><td><i class="red"></i>Red</td></tr>
            <tr><td><i class="red"></i>Red</td><td><i class="green"></i>Green</td></tr>
            <tr><td><i class="green"></i>Green</td><td><i class="blue"></i>Blue</td></tr>
            <tr><td><i class="blue"></i>Blue</td><td>Blocked by a yellow filter</td></tr>
          </tbody>
        </table>
      </div>
      <dl>
        <div>
          <dt>1942</dt>
          <dd>Kodak and the US military start work on a film that can find camouflage from the air. Green paint and green leaves look alike to the eye, but paint reflects much less infrared. On this film the leaves turn red and the paint doesn’t.</dd>
        </div>
        <div>
          <dt>After the war</dt>
          <dd>The film moves on to forestry, mining, archaeology and irrigation surveys. A 35mm version, later sold as Ektachrome Infrared, puts it in ordinary cameras in the 1960s.</dd>
        </div>
        <div>
          <dt>1967</dt>
          <dd>Karl Ferris photographs the Jimi Hendrix Experience in infrared at Kew Gardens in London. The picture becomes the US cover of <cite>Are You Experienced</cite>.</dd>
        </div>
        <div>
          <dt>2007 to 2009</dt>
          <dd>Kodak stops making the 35mm film, then announces the end of Aerochrome itself.</dd>
        </div>
        <div>
          <dt>2013</dt>
          <dd>Richard Mosse shows <cite>The Enclave</cite> at the Venice Biennale, a film about the war in eastern Congo shot on discontinued infrared film.</dd>
        </div>
      </dl>
      <p class="sources">
        Sources:
        <a href="https://125px.com/docs/unsorted/kodak/EN_ti2562.pdf">Kodak data sheet</a>,
        <a href="https://www.discovermagazine.com/kodaks-cold-war-era-pink-saturated-camouflage-detecting-film-5882">Discover</a>,
        <a href="https://en.wikipedia.org/wiki/Infrared_photography">Wikipedia on infrared photography</a>,
        <a href="https://en.wikipedia.org/wiki/Karl_Ferris">Karl Ferris</a>,
        <a href="https://www.photrio.com/forum/threads/aerochrome-is-now-discontinued.57606/">Photrio</a>,
        <a href="https://trevortweeten.com/The-Enclave/">The Enclave</a>.
      </p>
    </section>
  </main>

  <footer>Free and open source. Not made by or connected to Kodak.</footer>
</div>

{#if dropping}<div class="drop" aria-hidden="true"><span>Drop to add photos</span></div>{/if}

{#snippet problem()}
  {#if current?.status === 'error'}
    <p class="problem-text">{current.message}</p>
  {/if}
{/snippet}
