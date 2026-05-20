<script lang="ts">
  import type { HTMLButtonAttributes } from 'svelte/elements';
  import { buttonVariants, type ButtonVariants } from './index.js';
  import { cn } from '$lib/utils.js';

  let {
    class: className,
    variant,
    size,
    type = 'button',
    disabled,
    onclick,
    children,
    ...restProps
  }: ButtonVariants & HTMLButtonAttributes = $props();
</script>

<button
  {type}
  {disabled}
  class={cn(buttonVariants({ variant, size }), className)}
  {onclick}
  {...restProps}
>
  {@render children?.()}
</button>
