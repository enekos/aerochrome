<script lang="ts">
  import '@fontsource-variable/jost';
  import '@enekos/osagai/styles/theme.css';
  import '@enekos/osagai/styles/base.css';
  import { Overlays } from '@enekos/osagai';
  import '../app.css';

  let { children } = $props();
</script>

{@render children()}
<Overlays />
