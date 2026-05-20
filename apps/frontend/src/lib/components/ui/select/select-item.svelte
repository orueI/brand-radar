<script lang="ts">
  import { Select as SelectPrimitive } from 'bits-ui';
  import { cn } from '$lib/utils.js';

  let { class: className, children, ...restProps }: SelectPrimitive.ItemProps = $props();
</script>

<SelectPrimitive.Item
  data-slot="select-item"
  class={cn(
    'focus:bg-accent focus:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50 data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground relative flex w-full cursor-default select-none items-center rounded-sm py-1.5 px-2 text-sm outline-none',
    className
  )}
  {...restProps}
>
  {@render children?.()}
</SelectPrimitive.Item>
