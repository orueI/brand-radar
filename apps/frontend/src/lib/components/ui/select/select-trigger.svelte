<script lang="ts">
  import { Select as SelectPrimitive } from 'bits-ui';
  import { ChevronsUpDown } from 'lucide-svelte';
  import { cn } from '$lib/utils.js';

  let { class: className, children, ...restProps }: SelectPrimitive.TriggerProps = $props();
</script>

<SelectPrimitive.Trigger
  data-slot="select-trigger"
  class={cn(
    'border-input data-[placeholder]:text-muted-foreground [&_svg]:text-muted-foreground focus:border-ring focus:ring-ring/50 flex h-9 w-full items-center justify-between rounded-md border bg-transparent px-3 py-2 text-sm shadow-xs outline-none focus:ring-[3px] disabled:cursor-not-allowed disabled:opacity-50 *:line-clamp-1',
    className
  )}
  {...restProps}
>
  {@render children?.()}
  <ChevronsUpDown class="size-4 shrink-0 opacity-50" />
</SelectPrimitive.Trigger>
