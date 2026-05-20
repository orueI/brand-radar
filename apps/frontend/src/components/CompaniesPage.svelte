<script lang="ts">
  import { t } from '../lib/i18n';
  import { client } from '../lib/api';
  import { Button } from '../lib/components/ui/button/index.js';
  import * as Dialog from '../lib/components/ui/dialog/index.js';
  import * as Table from '../lib/components/ui/table/index.js';
  import { Badge } from '../lib/components/ui/badge/index.js';
  import CompanyForm from './CompanyForm.svelte';

  interface Company {
    id: number;
    name: string;
    urls: string[];
  }

  let companies = $state<Company[]>([]);
  let loading = $state(false);
  let error = $state('');

  let showCreate = $state(false);
  let showEdit = $state(false);
  let showDelete = $state(false);
  let editTarget = $state<Company | null>(null);
  let deleteTarget = $state<Company | null>(null);

  async function fetchCompanies() {
    loading = true;
    error = '';
    try {
      const res = await client.api.companies.$get();
      if (res.ok) {
        companies = (await res.json()) as Company[];
      }
    } catch {
      error = t('common.error');
    } finally {
      loading = false;
    }
  }

  fetchCompanies();

  async function handleCreate(data: { name: string; urls: string[] }) {
    try {
      const res = await client.api.companies.$post({ json: data });
      if (res.ok) {
        showCreate = false;
        await fetchCompanies();
      }
    } catch {
      error = t('common.error');
    }
  }

  async function handleEdit(data: { name: string; urls: string[] }) {
    if (!editTarget) return;
    try {
      const res = await client.api.companies[':id'].$put({
        param: { id: String(editTarget.id) },
        json: data,
      });
      if (res.ok) {
        showEdit = false;
        editTarget = null;
        await fetchCompanies();
      }
    } catch {
      error = t('common.error');
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    try {
      const res = await client.api.companies[':id'].$delete({
        param: { id: String(deleteTarget.id) },
      });
      if (res.ok) {
        showDelete = false;
        deleteTarget = null;
        await fetchCompanies();
      }
    } catch {
      error = t('common.error');
    }
  }

  function openEdit(company: Company) {
    editTarget = company;
    showEdit = true;
  }

  function openDelete(company: Company) {
    deleteTarget = company;
    showDelete = true;
  }
</script>

<div class="p-6">
  <header class="flex items-center justify-between mb-6">
    <h1 class="text-xl font-semibold">{t('companies.title')}</h1>
    <Button onclick={() => (showCreate = true)}>{t('companies.createTitle')}</Button>
  </header>

  {#if error}
    <p class="text-sm text-destructive mb-3">{error}</p>
  {/if}

  {#if loading}
    <p class="text-sm text-muted-foreground">{t('common.loading')}</p>
  {:else if companies.length === 0}
    <p class="text-sm text-muted-foreground">{t('common.noData')}</p>
  {:else}
    <div class="rounded-lg border">
      <Table.Table>
        <Table.TableHeader>
          <Table.TableRow class="hover:bg-transparent">
            <Table.TableHead>{t('companies.name')}</Table.TableHead>
            <Table.TableHead>{t('companies.urls')}</Table.TableHead>
            <Table.TableHead class="text-right">{t('companies.actions')}</Table.TableHead>
          </Table.TableRow>
        </Table.TableHeader>
        <Table.TableBody>
          {#each companies as company}
            <Table.TableRow>
              <Table.TableCell class="font-medium">{company.name}</Table.TableCell>
              <Table.TableCell>
                <div class="flex flex-wrap gap-1">
                  {#each company.urls as url}
                    <Badge variant="secondary" class="font-normal max-w-[200px] truncate">{url}</Badge>
                  {/each}
                </div>
              </Table.TableCell>
              <Table.TableCell class="text-right whitespace-nowrap">
                <Button variant="outline" size="sm" onclick={() => openEdit(company)}>
                  {t('common.edit')}
                </Button>
                <Button variant="destructive" size="sm" class="ml-2" onclick={() => openDelete(company)}>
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
      <Dialog.Title>{t('companies.createTitle')}</Dialog.Title>
    </Dialog.Header>
    <CompanyForm
      name=""
      urls={['']}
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
      <Dialog.Title>{t('companies.editTitle')}</Dialog.Title>
    </Dialog.Header>
    {#if editTarget}
      <CompanyForm
        name={editTarget.name}
        urls={editTarget.urls}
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
      <Dialog.Title>{t('companies.deleteTitle')}</Dialog.Title>
      <Dialog.Description>{t('companies.deleteConfirm')}</Dialog.Description>
    </Dialog.Header>
    <Dialog.Footer>
      <Button variant="outline" onclick={() => (showDelete = false)}>{t('common.cancel')}</Button>
      <Button variant="destructive" onclick={handleDelete}>{t('common.confirm')}</Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
