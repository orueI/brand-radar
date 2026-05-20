<script lang="ts">
  import { t } from '../lib/i18n';
  import { client } from '../lib/api';
  import { Button } from '../lib/components/ui/button/index.js';
  import { Input } from '../lib/components/ui/input/index.js';
  import { Label } from '../lib/components/ui/label/index.js';
  import * as Dialog from '../lib/components/ui/dialog/index.js';
  import L from 'leaflet';

  interface Props {
    open: boolean;
    onClose: () => void;
    onCreated: (loc: { id: number; name: string; latitude: string; longitude: string }) => void;
  }

  let { open, onClose, onCreated }: Props = $props();

  let name = $state('');
  let latitude = $state('');
  let longitude = $state('');
  let errors = $state<Record<string, string>>({});
  let mapContainer: HTMLDivElement | undefined = $state();
  let map: L.Map | undefined = $state();
  let marker: L.Marker | undefined = $state();

  $effect(() => {
    if (open && mapContainer && !map) {
      setTimeout(() => {
        if (!mapContainer) return;
        map = L.map(mapContainer).setView([48.85, 2.35], 4);
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '© OpenStreetMap contributors',
        }).addTo(map);
        map.on('click', (e: L.LeafletMouseEvent) => {
          latitude = e.latlng.lat.toFixed(6);
          longitude = e.latlng.lng.toFixed(6);
          if (marker) {
            marker.setLatLng(e.latlng);
          } else {
            marker = L.marker(e.latlng).addTo(map!);
          }
        });
      }, 100);
    }

    if (!open && map) {
      map.remove();
      map = undefined;
      marker = undefined;
    }
  });

  function validate(): boolean {
    const newErrors: Record<string, string> = {};
    if (!name.trim()) newErrors['name'] = t('common.required');
    if (!latitude) newErrors['lat'] = t('common.required');
    if (!longitude) newErrors['lng'] = t('common.required');
    errors = newErrors;
    return Object.keys(newErrors).length === 0;
  }

  async function handleSubmit(e: Event) {
    e.preventDefault();
    if (!validate()) return;
    try {
      const res = await client.api.locations.$post({
        json: { name: name.trim(), latitude, longitude },
      });
      if (res.ok) {
        const loc = (await res.json()) as { id: number; name: string; latitude: string; longitude: string };
        onCreated(loc);
        name = '';
        latitude = '';
        longitude = '';
        errors = {};
      }
    } catch {
      errors = { form: t('common.error') };
    }
  }
</script>

<svelte:head>
  <link
    rel="stylesheet"
    href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"
    crossorigin=""
  />
</svelte:head>

<Dialog.Root {open} onOpenChange={(v) => { if (!v) onClose(); }}>
  <Dialog.Content class="sm:max-w-lg">
    <Dialog.Header>
      <Dialog.Title>{t('locations.createTitle')}</Dialog.Title>
    </Dialog.Header>
    <form onsubmit={handleSubmit} class="flex flex-col gap-4">
      <div class="flex flex-col gap-2">
        <Label for="loc-name">{t('locations.name')}</Label>
        <Input id="loc-name" bind:value={name} />
        {#if errors['name']}<p class="text-xs text-destructive">{errors['name']}</p>{/if}
      </div>

      <div class="flex flex-col gap-2">
        <Label>{t('locations.clickMap')}</Label>
        <div class="w-full h-[250px] rounded-md border" bind:this={mapContainer}></div>
      </div>

      <div class="grid grid-cols-2 gap-3">
        <div class="flex flex-col gap-2">
          <Label for="loc-lat">{t('locations.latitude')}</Label>
          <Input id="loc-lat" bind:value={latitude} readonly />
          {#if errors['lat']}<p class="text-xs text-destructive">{errors['lat']}</p>{/if}
        </div>
        <div class="flex flex-col gap-2">
          <Label for="loc-lng">{t('locations.longitude')}</Label>
          <Input id="loc-lng" bind:value={longitude} readonly />
          {#if errors['lng']}<p class="text-xs text-destructive">{errors['lng']}</p>{/if}
        </div>
      </div>

      {#if errors['form']}<p class="text-xs text-destructive">{errors['form']}</p>{/if}

      <Dialog.Footer>
        <Button variant="outline" type="button" onclick={onClose}>{t('common.cancel')}</Button>
        <Button type="submit">{t('common.save')}</Button>
      </Dialog.Footer>
    </form>
  </Dialog.Content>
</Dialog.Root>
