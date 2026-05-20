<script lang="ts">
  import { t } from '../lib/i18n';
  import { client } from '../lib/api';
  import { Button } from '../lib/components/ui/button/index.js';
  import { Input } from '../lib/components/ui/input/index.js';
  import { Label } from '../lib/components/ui/label/index.js';
  import * as Dialog from '../lib/components/ui/dialog/index.js';
  import * as Select from '../lib/components/ui/select/index.js';
  import LocationSelect from './LocationSelect.svelte';

  interface Props {
    query: string;
    locationId: number | null;
    companyId: number | null;
    showCompanyField: boolean;
    onSubmit: (data: { query: string; locationId: number; companyId?: number }) => void;
    onCancel: () => void;
    submitLabel?: string;
  }

  let {
    query: initialQuery,
    locationId: initialLocationId,
    companyId: initialCompanyId,
    showCompanyField,
    onSubmit,
    onCancel,
    submitLabel,
  }: Props = $props();

  let query = $state(initialQuery);
  let locationId = $state<number | null>(initialLocationId);
  let companyId = $state<number | null>(initialCompanyId);
  let companyValue = $state<string | undefined>(initialCompanyId !== null ? String(initialCompanyId) : undefined);
  let errors = $state<Record<string, string>>({});

  interface CompanyOption {
    id: number;
    name: string;
  }

  let companies = $state<CompanyOption[]>([]);

  async function loadCompanies() {
    try {
      const res = await client.api.companies.$get();
      if (res.ok) {
        companies = (await res.json()) as CompanyOption[];
      }
    } catch {}
  }

  if (showCompanyField) {
    loadCompanies();
  }

  function validate(): boolean {
    const newErrors: Record<string, string> = {};
    if (!query.trim()) newErrors['query'] = t('common.required');
    if (!locationId) newErrors['location'] = t('common.required');
    if (showCompanyField && !companyId) newErrors['company'] = t('common.required');
    errors = newErrors;
    return Object.keys(newErrors).length === 0;
  }

  function handleSubmit(e: Event) {
    e.preventDefault();
    if (validate()) {
      const data: { query: string; locationId: number; companyId?: number } = {
        query: query.trim(),
        locationId: locationId!,
      };
      if (showCompanyField && companyId) {
        data.companyId = companyId;
      }
      onSubmit(data);
    }
  }

  function handleLocationSelect(id: number) {
    locationId = id;
  }
</script>

<form onsubmit={handleSubmit} class="flex flex-col gap-4">
  <div class="flex flex-col gap-2">
    <Label for="keyword-query">{t('keywords.query')}</Label>
    <Input id="keyword-query" bind:value={query} />
    {#if errors['query']}<p class="text-xs text-destructive">{errors['query']}</p>{/if}
  </div>

  {#if showCompanyField}
    <div class="flex flex-col gap-2">
      <Label>{t('keywords.company')}</Label>
      <Select.Root
        type="single"
        bind:value={companyValue}
        onValueChange={(v) => { companyId = v ? Number(v) : null; }}
      >
        <Select.Trigger>
          <Select.Value placeholder={t('keywords.selectCompany')} />
        </Select.Trigger>
        <Select.Content>
          {#each companies as company}
            <Select.Item value={String(company.id)} label={company.name}>{company.name}</Select.Item>
          {/each}
        </Select.Content>
      </Select.Root>
      {#if errors['company']}<p class="text-xs text-destructive">{errors['company']}</p>{/if}
    </div>
  {/if}

  <div class="flex flex-col gap-2">
    <Label>{t('keywords.location')}</Label>
    <LocationSelect selectedId={locationId} onSelect={handleLocationSelect} />
    {#if errors['location']}<p class="text-xs text-destructive">{errors['location']}</p>{/if}
  </div>

  <Dialog.Footer>
    <Button variant="outline" type="button" onclick={onCancel}>{t('common.cancel')}</Button>
    <Button type="submit">{submitLabel ?? t('common.save')}</Button>
  </Dialog.Footer>
</form>
