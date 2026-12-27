<script lang="ts">
  import { Button, Collapsible, Slider } from '@enekos/osagai';
  import { advanced, basic, classic, looks, sameSettings, type Settings } from './settings';

  let { settings, onchange }: { settings: Settings; onchange: (value: Settings) => void } = $props();

  type Control = (typeof basic)[number] | (typeof advanced)[number];

  function readout(key: keyof Settings) {
    const n = settings[key];
    if (key === 'threshold') return `${n}°`;
    if (key === 'strength' || key === 'pop' || key === 'saturation') return `${n}%`;
    return n > 0 ? `+${n}` : String(n);
  }
</script>

{#snippet slider(control: Control)}
  <div class={['adjustment', control.key]}>
    <span>{control.label}</span>
    <Slider
      size="sm" label={control.label} min={control.min} max={control.max} value={settings[control.key]}
      onchange={(value) => onchange({ ...settings, [control.key]: value })}
    />
    <button
      type="button" class="number" title={`Reset ${control.label.toLowerCase()}`}
      aria-label={`Reset ${control.label.toLowerCase()}`}
      onclick={() => onchange({ ...settings, [control.key]: classic[control.key] })}
    >{readout(control.key)}</button>
  </div>
{/snippet}

<div class="film-controls" role="group" aria-label="Film settings">
  <div class="top">
    <strong>Film settings</strong>
    <Button size="sm" flat variant="ghost" disabled={sameSettings(settings, classic)} onclick={() => onchange(classic)}>Reset</Button>
  </div>
  <div class="looks">
    {#each looks as look}
      <Button flat size="sm" pressed={sameSettings(settings, look.settings)} onclick={() => onchange(look.settings)}>
        {look.name}
      </Button>
    {/each}
  </div>
  {#each basic as control}
    {@render slider(control)}
  {/each}
  <Collapsible title="Thresholds & sky">
    {#each advanced as control}
      {@render slider(control)}
    {/each}
    <p>Lower the green threshold to include yellow leaves. Raise minimum saturation to leave muted colors alone.</p>
  </Collapsible>
</div>

<style>
  .film-controls { border-top: 1px solid var(--o-border); border-bottom: 1px solid var(--o-border); padding: 8px 0; margin-bottom: 6px; }
  .top { display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px; }
  .top strong { font-weight: 500; font-size: 17px; }
  .top :global(.o-btn) { padding: 0 4px; }
  .looks { display: grid; grid-template-columns: 1fr 1fr 1.16fr 0.8fr; gap: 5px; margin-bottom: 10px; }
  .looks :global(.o-btn) { padding: 0 4px; font-size: 13px; font-weight: 500; height: 34px; border-color: var(--o-border); }
  .looks :global(.o-btn[aria-pressed=true]) { color: var(--o-accent-ink); background: var(--o-accent); border-color: var(--o-accent-2); }
  .adjustment { display: grid; grid-template-columns: 108px minmax(0, 1fr) 40px; align-items: center; min-height: 36px; gap: 4px; font-size: 14px; }
  .adjustment :global(.o-slider-track) { height: 6px; background: var(--o-border); border: none; }
  .adjustment :global(.o-slider-fill) { background: var(--o-accent); }
  .adjustment :global(.o-slider-thumb) { width: 17px; height: 17px; border-radius: 50%; border-color: var(--o-border-strong); }
  .hue :global(.o-slider-track) { background: linear-gradient(90deg, #d12019, #e83c62, #cc0997); }
  .hue :global(.o-slider-fill) { background: none; }
  .number { background: none; border: 0; text-align: right; padding: 7px 2px; font-size: 14px; font-variant-numeric: tabular-nums; color: var(--o-text-2); }
  .number:hover { text-decoration: underline; color: var(--o-accent); }
  .film-controls :global(.o-collapsible-head) { min-height: 36px; font-size: 15px; font-weight: 500; }
  .film-controls :global(.o-collapsible-body) { padding: 0 0 6px; }
  p { color: var(--o-text-2); font-size: 14px; margin-top: 5px; }
</style>
