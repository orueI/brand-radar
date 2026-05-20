<script lang="ts">
  import { t } from '../lib/i18n';
  import { Button } from '../lib/components/ui/button/index.js';
  import { Input } from '../lib/components/ui/input/index.js';
  import { Label } from '../lib/components/ui/label/index.js';
  import * as Dialog from '../lib/components/ui/dialog/index.js';
  import { Trash2, Plus } from 'lucide-svelte';

  interface Props {
    name: string;
    urls: string[];
    onSubmit: (data: { name: string; urls: string[] }) => void;
    onCancel: () => void;
    submitLabel?: string;
  }

  let { name: initialName, urls: initialUrls, onSubmit, onCancel, submitLabel }: Props = $props();

  let name = $state(initialName);
  let urls = $state<string[]>([...initialUrls]);
  let errors = $state<Record<string, string>>({});

  function addUrl() {
    urls = [...urls, ''];
  }

  function removeUrl(index: number) {
    urls = urls.filter((_, i) => i !== index);
  }

  function updateUrl(index: number, value: string) {
    urls = urls.map((u, i) => (i === index ? value : u));
  }

  function validate(): boolean {
    const newErrors: Record<string, string> = {};
    if (!name.trim()) {
      newErrors['name'] = t('common.required');
    }
    if (urls.length === 0) {
      newErrors['urls'] = t('common.required');
    } else {
      for (let i = 0; i < urls.length; i++) {
        try {
          new URL(urls[i]);
        } catch {
          newErrors[`url_${i}`] = t('common.invalidUrl');
        }
      }
    }
    errors = newErrors;
    return Object.keys(newErrors).length === 0;
  }

  function handleSubmit(e: Event) {
    e.preventDefault();
    if (validate()) {
      onSubmit({ name: name.trim(), urls: urls.map((u) => u.trim()) });
    }
  }
</script>

<form onsubmit={handleSubmit} class="flex flex-col gap-4">
  <div class="flex flex-col gap-2">
    <Label for="company-name">{t('companies.name')}</Label>
    <Input id="company-name" bind:value={name} />
    {#if errors['name']}<p class="text-xs text-destructive">{errors['name']}</p>{/if}
  </div>

  <div class="flex flex-col gap-2">
    <Label>{t('companies.urls')}</Label>
    {#each urls as url, i}
      <div class="flex gap-2 items-start">
        <div class="flex-1 flex flex-col gap-1">
          <Input
            value={url}
            oninput={(e) => updateUrl(i, (e.target as HTMLInputElement).value)}
            placeholder="https://example.com"
          />
          {#if errors[`url_${i}`]}<p class="text-xs text-destructive">{errors[`url_${i}`]}</p>{/if}
        </div>
        <Button variant="outline" size="icon" type="button" onclick={() => removeUrl(i)}>
          <Trash2 class="size-4" />
        </Button>
      </div>
    {/each}
    {#if errors['urls']}<p class="text-xs text-destructive">{errors['urls']}</p>{/if}
    <Button variant="outline" size="sm" type="button" onclick={addUrl} class="w-fit">
      <Plus class="size-4" />
      {t('companies.addUrl')}
    </Button>
  </div>

  <Dialog.Footer>
    <Button variant="outline" type="button" onclick={onCancel}>{t('common.cancel')}</Button>
    <Button type="submit">{submitLabel ?? t('common.save')}</Button>
  </Dialog.Footer>
</form>
