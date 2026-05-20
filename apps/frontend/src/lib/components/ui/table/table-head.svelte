<script lang="ts">
  import { cn } from '$lib/utils.js';
  import type { HTMLThAttributes } from 'svelte/elements';
  let { class: className, children, ...restProps }: HTMLThAttributes = $props();
</script>
<th
  data-slot="table-head"
  class={cn(
    'text-muted-foreground h-10 px-4 text-left align-middle text-xs font-medium tracking-wide uppercase [&:has([role=checkbox])]:pr-0 [&>[role=checkbox]]:translate-y-[2px]',
    className
  )}
  {...restProps}
>
  {@render children?.()}
</th>
