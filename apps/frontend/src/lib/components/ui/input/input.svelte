<script lang="ts">
  import type { HTMLInputAttributes } from 'svelte/elements';
  import { cn } from '$lib/utils.js';

  let {
    class: className,
    type = 'text',
    value = $bindable(''),
    ...restProps
  }: HTMLInputAttributes & { value?: string } = $props();
</script>

<input
  {type}
  bind:value
  data-slot="input"
  class={cn(
    'border-input placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/50 flex h-9 w-full min-w-0 rounded-md border bg-transparent px-3 py-1 text-sm shadow-xs transition-[color,box-shadow] outline-none focus-visible:ring-[3px] disabled:cursor-not-allowed disabled:opacity-50 read-only:bg-muted read-only:text-muted-foreground',
    className
  )}
  {...restProps}
/>
