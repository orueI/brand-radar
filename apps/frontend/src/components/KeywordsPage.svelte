<script lang="ts">
  import { t } from '../lib/i18n';
  import { client } from '../lib/api';
  import { Button } from '../lib/components/ui/button/index.js';
  import * as Dialog from '../lib/components/ui/dialog/index.js';
  import * as Table from '../lib/components/ui/table/index.js';
  import KeywordForm from './KeywordForm.svelte';

  interface KeywordRow {
    id: number;
    query: string;
    location: { id: number; name: string; latitude: string; longitude: string };
  }

  let keywords = $state<KeywordRow[]>([]);
  let loading = $state(false);
  let error = $state('');

  let showCreate = $state(false);
  let showEdit = $state(false);
  let showDelete = $state(false);
  let editTarget = $state<KeywordRow | null>(null);
  let deleteTarget = $state<KeywordRow | null>(null);

  async function fetchKeywords() {
    loading = true;
    error = '';
    try {
      const res = await client.api.keywords.$get();
      if (res.ok) {
        keywords = (await res.json()) as KeywordRow[];
      }
    } catch {
      error = t('common.error');
    } finally {
      loading = false;
    }
  }

  fetchKeywords();

  async function handleCreate(data: { query: string; locationId: number; companyId?: number }) {
    try {
      const res = await client.api.keywords.$post({
        json: { query: data.query, locationId: data.locationId, companyId: data.companyId! },
      });
      if (res.ok) {
        showCreate = false;
        await fetchKeywords();
      }
    } catch {
      error = t('common.error');
    }
  }

  async function handleEdit(data: { query: string; locationId: number }) {
    if (!editTarget) return;
    try {
      const res = await client.api.keywords[':id'].$put({
        param: { id: String(editTarget.id) },
        json: { query: data.query, locationId: data.locationId },
      });
      if (res.ok) {
        showEdit = false;
        editTarget = null;
        await fetchKeywords();
      }
    } catch {
      error = t('common.error');
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    try {
      const res = await client.api.keywords[':id'].$delete({
        param: { id: String(deleteTarget.id) },
      });
      if (res.ok) {
        showDelete = false;
        deleteTarget = null;
        await fetchKeywords();
      }
    } catch {
      error = t('common.error');
    }
  }

  function openEdit(kw: KeywordRow) {
    editTarget = kw;
    showEdit = true;
  }

  function openDelete(kw: KeywordRow) {
    deleteTarget = kw;
    showDelete = true;
  }
</script>

<div class="p-6">
  <header class="flex items-center justify-between mb-6">
    <h1 class="text-xl font-semibold">{t('keywords.title')}</h1>
    <Button onclick={() => (showCreate = true)}>{t('keywords.createTitle')}</Button>
  </header>

  {#if error}
    <p class="text-sm text-destructive mb-3">{error}</p>
  {/if}

  {#if loading}
    <p class="text-sm text-muted-foreground">{t('common.loading')}</p>
  {:else if keywords.length === 0}
    <p class="text-sm text-muted-foreground">{t('common.noData')}</p>
  {:else}
    <div class="rounded-lg border">
      <Table.Table>
        <Table.TableHeader>
          <Table.TableRow class="hover:bg-transparent">
            <Table.TableHead>{t('keywords.query')}</Table.TableHead>
            <Table.TableHead>{t('keywords.location')}</Table.TableHead>
            <Table.TableHead class="text-right">{t('keywords.actions')}</Table.TableHead>
          </Table.TableRow>
        </Table.TableHeader>
        <Table.TableBody>
          {#each keywords as kw}
            <Table.TableRow>
              <Table.TableCell class="font-medium">{kw.query}</Table.TableCell>
              <Table.TableCell class="text-muted-foreground">{kw.location.name}</Table.TableCell>
              <Table.TableCell class="text-right whitespace-nowrap">
                <Button variant="outline" size="sm" onclick={() => openEdit(kw)}>
                  {t('common.edit')}
                </Button>
                <Button variant="destructive" size="sm" class="ml-2" onclick={() => openDelete(kw)}>
                  {t('common.delete')}
                </Button>
              </Table.TableCell>
            </Table.TableRow>
          {/each}
        </Table.TableBody>
      </Table.Table>
    </div>
  {/if}
</div>

<!-- Create Dialog -->
<Dialog.Root bind:open={showCreate}>
  <Dialog.Content>
    <Dialog.Header>
      <Dialog.Title>{t('keywords.createTitle')}</Dialog.Title>
    </Dialog.Header>
    <KeywordForm
      query=""
      locationId={null}
      companyId={null}
      showCompanyField={true}
      onSubmit={handleCreate}
      onCancel={() => (showCreate = false)}
      submitLabel={t('common.create')}
    />
  </Dialog.Content>
</Dialog.Root>

<!-- Edit Dialog -->
<Dialog.Root bind:open={showEdit}>
  <Dialog.Content>
    <Dialog.Header>
      <Dialog.Title>{t('keywords.editTitle')}</Dialog.Title>
    </Dialog.Header>
    {#if editTarget}
      <KeywordForm
        query={editTarget.query}
        locationId={editTarget.location.id}
        companyId={null}
        showCompanyField={false}
        onSubmit={handleEdit}
        onCancel={() => (showEdit = false)}
      />
    {/if}
  </Dialog.Content>
</Dialog.Root>

<!-- Delete Dialog -->
<Dialog.Root bind:open={showDelete}>
  <Dialog.Content class="sm:max-w-md">
    <Dialog.Header>
      <Dialog.Title>{t('keywords.deleteTitle')}</Dialog.Title>
      <Dialog.Description>{t('keywords.deleteConfirm')}</Dialog.Description>
    </Dialog.Header>
    <Dialog.Footer>
      <Button variant="outline" onclick={() => (showDelete = false)}>{t('common.cancel')}</Button>
      <Button variant="destructive" onclick={handleDelete}>{t('common.confirm')}</Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
