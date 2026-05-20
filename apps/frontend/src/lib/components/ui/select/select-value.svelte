<script lang="ts">
  import { Select as SelectPrimitive } from 'bits-ui';
  import { cn } from '$lib/utils.js';

  let { class: className, ...restProps }: SelectPrimitive.ValueProps = $props();
</script>

<SelectPrimitive.Value
  data-slot="select-value"
  class={cn('', className)}
  {...restProps}
/>
