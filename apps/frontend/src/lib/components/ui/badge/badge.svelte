<script lang="ts">
  import type { HTMLAttributes } from 'svelte/elements';
  import { badgeVariants, type BadgeVariants } from './index.js';
  import { cn } from '$lib/utils.js';

  let { class: className, variant, children, ...restProps }: BadgeVariants & HTMLAttributes<HTMLSpanElement> = $props();
</script>

<span class={cn(badgeVariants({ variant }), className)} {...restProps}>
  {@render children?.()}
</span>
