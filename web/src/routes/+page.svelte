<script lang="ts">
  import { onDestroy, tick } from 'svelte';
  import {
    Badge, Button, Card, Dropzone, Notice, Page, Progress, Slider, Tile, errorMessage, toast
  } from '@enekos/osagai';
  import { convertFile, type ConversionResult } from '$lib/converter';
  import { ACCEPT, formatBytes, isSupported, outputName } from '$lib/formats';

  interface JobBase {
    id: number;
    file: File;
    originalUrl: string;
    position: number;
  }

  type Job = JobBase & (
    | { status: 'queued' | 'processing' }
    | { status: 'done'; result: ConversionResult; resultUrl: string; outputName: string }
    | { status: 'error'; message: string }
  );

  const repository = 'https://github.com/enekos/aerochrome';
  let jobs = $state<Job[]>([]);
  let running = $state(false);
  let nextId = 0;
  let completed = $derived(jobs.filter((job) => job.status === 'done').length);

  function addFiles(files: File[]) {
    const supported = files.filter(isSupported);
    const rejected = files.length - supported.length;
    if (rejected > 0) {
      toast.error(`${rejected} file${rejected === 1 ? '' : 's'} skipped. Use JPEG, PNG, WebP, GIF or BMP.`);
    }
    for (const file of supported) {
      jobs.push({
        id: nextId++, file, originalUrl: URL.createObjectURL(file),
        position: 50, status: 'queued'
      });
    }
    if (supported.length > 0) void runQueue();
  }

  async function revealJob(id: number) {
    await tick();
    document.getElementById(`job-${id}`)?.scrollIntoView({ behavior: 'auto', block: 'start' });
  }

  async function runQueue() {
    if (running) return;
    running = true;
    try {
      let next = jobs.findIndex((job) => job.status === 'queued');
      while (next !== -1) {
        const job = jobs[next];
        if (!job) break;
        jobs[next] = { ...job, status: 'processing' };
        try {
          const result = await convertFile(job.file);
          const index = jobs.findIndex((candidate) => candidate.id === job.id);
          if (index !== -1) {
            jobs[index] = {
              ...job, status: 'done', result,
              resultUrl: URL.createObjectURL(result.blob), outputName: outputName(job.file.name)
            };
            if (jobs.filter((candidate) => candidate.status === 'done').length === 1) {
              await revealJob(job.id);
            }
          }
        } catch (error) {
          const index = jobs.findIndex((candidate) => candidate.id === job.id);
          if (index !== -1) jobs[index] = { ...job, status: 'error', message: errorMessage(error) };
        }
        next = jobs.findIndex((candidate) => candidate.status === 'queued');
      }
    } finally {
      running = false;
      const developed = jobs.filter((job) => job.status === 'done').length;
      const failed = jobs.filter((job) => job.status === 'error').length;
      if (developed > 0) {
        toast.ok(failed > 0
          ? `${developed} developed; ${failed} could not be converted.`
          : `${developed} photo${developed === 1 ? '' : 's'} developed and ready to download.`);
      }
    }
  }

  function removeJob(job: Job) {
    if (job.status === 'processing') return;
    URL.revokeObjectURL(job.originalUrl);
    if (job.status === 'done') URL.revokeObjectURL(job.resultUrl);
    jobs = jobs.filter((candidate) => candidate.id !== job.id);
  }

  function clearJobs() {
    if (running) return;
    for (const job of jobs) {
      URL.revokeObjectURL(job.originalUrl);
      if (job.status === 'done') URL.revokeObjectURL(job.resultUrl);
    }
    jobs = [];
  }

  onDestroy(() => {
    for (const job of jobs) {
      URL.revokeObjectURL(job.originalUrl);
      if (job.status === 'done') URL.revokeObjectURL(job.resultUrl);
    }
  });
</script>

<svelte:head>
  <title>Aerochrome — See the invisible</title>
  <meta property="og:title" content="Aerochrome — See the invisible" />
  <meta property="og:description" content="Pink forests. Magenta meadows. Deep-blue skies. Develop your photos as infrared film, privately in your browser." />
</svelte:head>

<Page>
  <nav class="topbar" aria-label="Main navigation">
    <a class="brand" href="./" aria-label="Aerochrome home"><span class="brand-mark">A</span> Aerochrome</a>
    <div class="nav-links">
      <a href="#how">How it works</a>
      <a href="#apps">Use it anywhere</a>
      <Button href={repository} target="_blank" rel="noreferrer">GitHub</Button>
    </div>
  </nav>

  <section class="hero" id="convert">
    <div class="hero-copy">
      <Badge>Free · Open source · No account</Badge>
      <h1>See the <span>invisible.</span></h1>
      <p class="lede">Turn ordinary photos into the pink-and-magenta world of Kodak Aerochrome, directly in your browser.</p>
      <div class="hero-notes">
        <span>Full resolution</span><span>EXIF orientation</span><span>Batch conversion</span>
      </div>
    </div>
    <div class="converter">
      <Card padding="md" tone="accent">
        <Dropzone
          title="Drop photos here"
          hint="or click to choose from your device"
          accept={ACCEPT}
          multiple
          onfiles={addFiles}
        />
        <p class="privacy"><strong>Photos never leave your device and are never uploaded to any server.</strong><br />Every pixel is converted locally in your browser.</p>
      </Card>
      <ol class="workflow-steps" aria-label="How to convert a photo">
        <li><span>1</span>Drop photos</li>
        <li><span>2</span>Compare the look</li>
        <li><span>3</span>Download</li>
      </ol>
      <p class="format-note">JPEG, PNG, WebP, GIF or BMP · Full resolution · Batch conversion</p>
    </div>
  </section>

  {#if jobs.length > 0}
    <section class="results" aria-live="polite">
      <div class="section-heading">
        <div><span class="eyebrow">Your darkroom</span><h2>Developed photos <span class="count">{completed}/{jobs.length}</span></h2></div>
        <Button onclick={clearJobs} disabled={running}>Clear all</Button>
      </div>
      {#each jobs as job (job.id)}
        <div class="job-card" id={`job-${job.id}`}>
        <Card padding="md">
          <div class="job-heading">
            <div class="job-name"><strong>{job.file.name}</strong><span>{formatBytes(job.file.size)}</span></div>
            <div class="job-actions">
              {#if job.status === 'done'}
                <Button variant="primary" size="sm" icon="download" href={job.resultUrl} download={job.outputName}>Download</Button>
              {/if}
              <Button size="sm" label="Remove photo" icon="x" onclick={() => removeJob(job)} disabled={job.status === 'processing'} />
            </div>
          </div>
          {#if job.status === 'queued'}
            <div class="pending"><Progress value={null} label={`Waiting to convert ${job.file.name}`} /><span>Waiting…</span></div>
          {:else if job.status === 'processing'}
            <div class="pending"><Progress value={null} label={`Converting ${job.file.name}`} /><span>Developing infrared layers…</span></div>
          {:else if job.status === 'done'}
            <div class="comparison" style={`--split: ${job.position}%`}>
              <img src={job.resultUrl} alt={`Aerochrome conversion of ${job.file.name}`} />
              <img class="before" src={job.originalUrl} alt={`Original ${job.file.name}`} />
              <span class="comparison-label before-label">Before</span>
              <span class="comparison-label after-label">Aerochrome</span>
              <span class="divider" aria-hidden="true"></span>
            </div>
            <div class="comparison-control">
              <Slider bind:value={job.position} min={0} max={100} label={`Compare original and Aerochrome for ${job.file.name}`} />
            </div>
            <div class="job-footer">
              <span>{job.result.width} × {job.result.height} · {formatBytes(job.result.blob.size)}</span>
            </div>
          {:else if job.status === 'error'}
            <Notice tone="error" title="Could not convert this photo">{job.message}</Notice>
          {/if}
        </Card>
        </div>
      {/each}
    </section>
  {/if}

  <section class="how" id="how">
    <div class="section-heading"><div><span class="eyebrow">The look</span><h2>Not a pink filter.</h2></div></div>
    <div class="feature-grid">
      <Card title="Infrared, remapped" description="Aerochrome records near-infrared as red, visible red as green, and visible green as blue. Healthy foliage becomes pink, red and magenta." />
      <Card title="Calibrated on real film" description="Foliage hue, sky response, cloud shadows, skin and slide-film contrast are modeled separately—not applied as one global hue rotation." />
      <Card title="Private by architecture" description="There is no image server. Files are decoded and developed in a Web Worker on your device, then downloaded directly from memory." />
    </div>
  </section>

  <section class="apps" id="apps">
    <div class="section-heading"><div><span class="eyebrow">One look, every workflow</span><h2>Use it anywhere.</h2></div></div>
    <div class="app-grid">
      <Tile title="Lightroom Classic" description="Develop selected photos and import the results with the bundled plug-in." href={`${repository}#lightroom-classic`}>Plug-and-play installer</Tile>
      <Tile title="People, too" description="Spatial skin context keeps faces luminous, recovers lip color and avoids green skin—without smoothing facial detail." href={`${repository}#how-the-film-simulation-works`}>Portrait-friendly film</Tile>
      <Tile title="Command line" description="Batch-convert full-resolution photos locally with a single prebuilt binary." href={`${repository}#command-line`}>Linux · macOS · Windows</Tile>
    </div>
  </section>

  <footer>
    <span>Aerochrome is an independent open-source emulation. Kodak is a trademark of its respective owner.</span>
    <a href={repository}>View source on GitHub</a>
  </footer>
</Page>
