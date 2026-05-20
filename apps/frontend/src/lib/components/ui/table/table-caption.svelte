<script lang="ts">
  import { cn } from '$lib/utils.js';
  import type { HTMLAttributes } from 'svelte/elements';
  let { class: className, children, ...restProps }: HTMLAttributes<HTMLTableCaptionElement> = $props();
</script>
<caption
  data-slot="table-caption"
  class={cn('text-muted-foreground mt-4 text-sm', className)}
  {...restProps}
>
  {@render children?.()}
</caption>
