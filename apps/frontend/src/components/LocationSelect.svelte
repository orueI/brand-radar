<script lang="ts">
  import { t } from '../lib/i18n';
  import { client } from '../lib/api';
  import { Input } from '../lib/components/ui/input/index.js';
  import LocationDialog from './LocationDialog.svelte';

  interface Props {
    selectedId: number | null;
    onSelect: (id: number) => void;
  }

  let { selectedId, onSelect }: Props = $props();

  interface LocationOption {
    id: number;
    name: string;
    latitude: string;
    longitude: string;
  }

  let locations = $state<LocationOption[]>([]);
  let search = $state('');
  let showDropdown = $state(false);
  let showLocationDialog = $state(false);

  async function loadLocations() {
    try {
      const res = await client.api.locations.$get();
      if (res.ok) {
        locations = (await res.json()) as LocationOption[];
      }
    } catch {}
  }

  loadLocations();

  let filtered = $derived(
    search.trim()
      ? locations.filter((l) => l.name.toLowerCase().includes(search.toLowerCase()))
      : locations
  );

  let selectedName = $derived(
    locations.find((l) => l.id === selectedId)?.name ?? ''
  );

  function handleSelect(loc: LocationOption) {
    onSelect(loc.id);
    search = '';
    showDropdown = false;
  }

  function handleFocus() {
    showDropdown = true;
  }

  function handleBlur() {
    setTimeout(() => { showDropdown = false; }, 200);
  }

  function openCreateLocation() {
    showDropdown = false;
    showLocationDialog = true;
  }

  function handleLocationCreated(loc: LocationOption) {
    locations = [...locations, loc];
    onSelect(loc.id);
    showLocationDialog = false;
  }
</script>

<div class="relative">
  <Input
    placeholder={selectedId ? selectedName : t('keywords.searchLocation')}
    bind:value={search}
    onfocus={handleFocus}
    onblur={handleBlur}
  />

  {#if showDropdown}
    <div class="absolute top-full left-0 right-0 z-50 bg-card border border-border border-t-0 max-h-[200px] overflow-y-auto shadow-md">
      {#each filtered as loc}
        <button
          type="button"
          class="block w-full text-left px-3 py-2 text-sm hover:bg-accent cursor-pointer"
          onmousedown={() => handleSelect(loc)}
        >
          {loc.name} <span class="text-xs text-muted-foreground">({loc.latitude}, {loc.longitude})</span>
        </button>
      {/each}
      <button
        type="button"
        class="block w-full text-left px-3 py-2 text-sm font-semibold border-t border-border hover:bg-accent cursor-pointer"
        onmousedown={openCreateLocation}
      >
        + {t('keywords.createLocation')}
      </button>
    </div>
  {/if}
</div>

{#if showLocationDialog}
  <LocationDialog
    open={showLocationDialog}
    onClose={() => (showLocationDialog = false)}
    onCreated={handleLocationCreated}
  />
{/if}
