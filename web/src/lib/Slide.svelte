<script lang="ts">
  import type { Snippet } from 'svelte';
  import { prefersReducedMotion, Tween } from 'svelte/motion';
  import { cubicInOut } from 'svelte/easing';

  interface Props {
    title: string;
    detail?: string | undefined;
    original: string;
    /** The converted photo. Without it the slide shows only the original. */
    developed?: string | undefined;
    /** The photo is still being converted, or is waiting for its turn. */
    pending?: 'waiting' | 'developing' | undefined;
    /** Replaces the photo, for one that can't be shown. */
    problem?: Snippet | undefined;
  }

  let { title, detail, original, developed, pending, problem }: Props = $props();

  const MIDDLE = 50;
  const split = new Tween(MIDDLE, { easing: cubicInOut });
  let frame = $state<HTMLDivElement>();
  let dragging = $state(false);

  let watched = false;

  // Sweep the result in, but only for someone who saw it being developed.
  $effect(() => {
    if (pending) watched = true;
    if (!developed || !watched) return;
    watched = false;
    if (prefersReducedMotion.current) return;
    void split.set(100, { duration: 0 });
    void split.set(MIDDLE, { duration: 1100, delay: 150 });
  });

  function moveTo(event: PointerEvent) {
    if (!frame) return;
    const box = frame.getBoundingClientRect();
    const percent = ((event.clientX - box.left) / box.width) * 100;
    void split.set(Math.min(100, Math.max(0, percent)), { duration: 0 });
  }

  function startDrag(event: PointerEvent) {
    if (!developed || event.button !== 0) return;
    frame?.setPointerCapture(event.pointerId);
    dragging = true;
    moveTo(event);
  }
</script>

<figure class="slide">
  <figcaption>
    <span class="title">{title}</span>
    {#if detail}<span class="detail">{detail}</span>{/if}
  </figcaption>

  {#if problem}
    <div class="problem">{@render problem()}</div>
  {:else}
    <!-- The range input below is the keyboard and screen reader control. -->
    <div
      class={['frame', pending, { comparable: developed, dragging }]}
      role="presentation"
      bind:this={frame}
      style:--split={`${split.current}%`}
      onpointerdown={startDrag}
      onpointermove={(event) => dragging && moveTo(event)}
      onpointerup={() => (dragging = false)}
      onpointercancel={() => (dragging = false)}
    >
      <img src={original} alt={`${title}, original`} draggable="false" />
      {#if pending}
        <span class="safelight" aria-hidden="true"></span>
        <p class="stage">{pending === 'developing' ? 'Developing…' : 'Waiting its turn'}</p>
      {/if}
      {#if developed}
        <img class="developed" src={developed} alt={`${title}, Aerochrome version`} draggable="false" />
        <input
          type="range" min="0" max="100" step="1" aria-label="Move the line between the original and Aerochrome"
          bind:value={() => Math.round(split.current), (value) => void split.set(value, { duration: 0 })}
        />
        <span class="line" aria-hidden="true">
          <svg viewBox="0 0 32 32"><path d="m12 10-6 6 6 6M20 10l6 6-6 6" /></svg>
        </span>
      {/if}
    </div>
  {/if}

  <div class="sides">
    {#if developed}<span>Original</span><span>Aerochrome</span>{:else}&nbsp;{/if}
  </div>
</figure>

<style>
  .slide {
    width: fit-content;
    max-width: 100%;
    margin: 0;
    padding: 0 clamp(14px, 3vw, 34px);
    border-radius: 9px;
    background: var(--mount);
    box-shadow: 0 0 0 1px var(--mount-edge), 0 1px 0 1px var(--mount-edge), 0 14px 30px -18px rgb(23 48 43 / 45%);
  }

  figcaption, .sides {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    height: clamp(40px, 5vw, 52px);
    color: var(--o-text-2);
    font-size: 15px;
  }
  figcaption { container-type: inline-size; }
  .title { overflow: hidden; color: var(--o-text); font-weight: 500; text-overflow: ellipsis; white-space: nowrap; }
  .detail { flex-shrink: 0; font-variant-numeric: tabular-nums; }

  .frame {
    position: relative;
    overflow: hidden;
    border-radius: 3px;
    background: var(--o-surface-3);
    box-shadow: 0 0 0 1px rgb(23 48 43 / 35%);
    user-select: none;
    -webkit-user-select: none;
  }
  .comparable { cursor: ew-resize; touch-action: pan-y pinch-zoom; }

  img { display: block; max-width: 100%; max-height: min(64vh, 680px); }
  .developed { position: absolute; inset: 0; width: 100%; height: 100%; clip-path: inset(0 0 0 var(--split)); }

  /* Under the safelight: the photo stays red and gray until it is developed. */
  .frame > img:first-child { transition: filter 0.4s; }
  .waiting > img, .developing > img { filter: grayscale(1) contrast(0.8) brightness(1.1); }
  .safelight { position: absolute; inset: 0; overflow: hidden; background: #c3123f; mix-blend-mode: multiply; }
  .waiting .safelight { background: #8d9b94; }
  .developing::after {
    position: absolute; inset: 0; content: '';
    background: linear-gradient(100deg, transparent 32%, rgb(255 214 222 / 60%) 50%, transparent 68%);
    animation: wash 1.9s cubic-bezier(0.45, 0, 0.55, 1) infinite;
  }
  @keyframes wash { from { transform: translateX(-75%); } to { transform: translateX(75%); } }
  .stage {
    position: absolute; z-index: 1; top: 50%; left: 50%; padding: 10px 22px; translate: -50% -50%;
    border-radius: 5px; background: var(--mount); color: var(--o-text); font-size: 22px; font-weight: 500; white-space: nowrap;
  }

  input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; pointer-events: none; }
  .frame:has(input:focus-visible) { outline: 3px solid var(--o-accent); outline-offset: 3px; }

  .line { position: absolute; top: 0; bottom: 0; left: var(--split); width: 2px; margin-left: -1px; background: #fff; pointer-events: none; }
  .line svg {
    position: absolute; top: 50%; left: 50%; width: 38px; height: 38px; translate: -50% -50%;
    border-radius: 50%; background: #fff; box-shadow: 0 1px 5px rgb(23 48 43 / 40%);
    fill: none; stroke: var(--o-text); stroke-width: 2; stroke-linecap: round; stroke-linejoin: round;
    transition: scale 0.15s;
  }
  .dragging .line svg { scale: 0.86; }

  .problem { display: grid; width: 620px; max-width: 100%; min-height: 300px; padding: 32px; place-content: center; border-radius: 3px; background: var(--o-surface-2); box-shadow: inset 0 0 0 1px var(--o-border); }
</style>
