<script lang="ts">
  import { client } from '../lib/api';
  import { Button } from '../lib/components/ui/button/index.js';
  import * as Select from '../lib/components/ui/select/index.js';
  import * as Table from '../lib/components/ui/table/index.js';
  import { Badge } from '../lib/components/ui/badge/index.js';
  import { t } from '../lib/i18n';

  interface Company {
    id: number;
    name: string;
    urls: string[];
  }

  interface Classification {
    companyId: number;
    category: string | null;
    classifiedAt: string;
  }

  interface SearchResult {
    id: number;
    keywordId: number;
    position: number | null;
    siteUrl: string;
    redirectUrl: string | null;
    createdAt: string;
    classifications: Classification[];
  }

  interface SummaryDistribution {
    count: number;
    percent: number;
  }

  interface Summary {
    companyId: number;
    total: number;
    distribution: {
      official: SummaryDistribution;
      affiliate: SummaryDistribution;
      competitor: SummaryDistribution;
      competitor_affiliate: SummaryDistribution;
      unknown: SummaryDistribution;
    };
  }

  // State
  let companies = $state<Company[]>([]);
  let selectedCompanyId = $state<string>('');
  let dateFrom = $state(getDefaultFrom());
  let dateTo = $state(getDefaultTo());
  let results = $state<SearchResult[]>([]);
  let summary = $state<Summary | null>(null);
  let loading = $state(false);
  let scanLoading = $state(false);
  let error = $state('');

  function getDefaultFrom(): string {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    return d.toISOString().slice(0, 10);
  }

  function getDefaultTo(): string {
    return new Date().toISOString().slice(0, 10);
  }

  // Load companies on mount
  async function fetchCompanies() {
    try {
      const res = await client.api.companies.$get();
      if (res.ok) {
        companies = (await res.json()) as Company[];
      }
    } catch {
      error = t('common.error');
    }
  }
  fetchCompanies();

  // Fetch analytics results
  async function fetchResults() {
    if (!selectedCompanyId) return;
    loading = true;
    error = '';
    try {
      // Fetch summary
      const summaryRes = await fetch(
        `${getBaseUrl()}/api/monitoring/summary/${selectedCompanyId}?from=${dateFrom}&to=${dateTo}`
      );
      if (summaryRes.ok) {
        summary = await summaryRes.json();
      }

      // Fetch results for all keywords of this company
      const resultsRes = await fetch(
        `${getBaseUrl()}/api/monitoring/results-by-company/${selectedCompanyId}?from=${dateFrom}&to=${dateTo}`
      );
      if (resultsRes.ok) {
        const data = await resultsRes.json();
        results = data.results || [];
      }
    } catch {
      error = t('common.error');
    } finally {
      loading = false;
    }
  }

  // Trigger scan
  async function triggerScan() {
    if (!selectedCompanyId) return;
    scanLoading = true;
    error = '';
    try {
      const res = await fetch(`${getBaseUrl()}/api/monitoring/scan-company`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ companyId: Number(selectedCompanyId) }),
      });
      if (res.ok) {
        // Wait a bit then refresh
        setTimeout(() => fetchResults(), 2000);
      } else {
        error = 'Scan failed';
      }
    } catch {
      error = t('common.error');
    } finally {
      scanLoading = false;
    }
  }

  function getBaseUrl(): string {
    return import.meta.env.DEV ? 'http://localhost:3000' : '';
  }

  function categoryBadgeVariant(category: string | null): 'default' | 'secondary' | 'destructive' | 'outline' {
    switch (category) {
      case 'official': return 'default';
      case 'affiliate': return 'secondary';
      case 'competitor': return 'destructive';
      case 'competitor_affiliate': return 'destructive';
      default: return 'outline';
    }
  }

  function categoryLabel(category: string | null): string {
    switch (category) {
      case 'official': return 'Official';
      case 'affiliate': return 'Affiliate';
      case 'competitor': return 'Competitor';
      case 'competitor_affiliate': return 'Competitor Affiliate';
      default: return 'Unknown';
    }
  }

  function formatDate(dateStr: string): string {
    return new Date(dateStr).toLocaleString();
  }

  function getDomain(url: string): string {
    try {
      return new URL(url).hostname.replace(/^www\./, '');
    } catch {
      return url;
    }
  }
</script>

<div class="p-6 space-y-6">
  <!-- Header -->
  <header>
    <h1 class="text-xl font-semibold">{t('monitoring.title')}</h1>
    <p class="text-sm text-muted-foreground mt-1">{t('monitoring.description')}</p>
  </header>

  <!-- Filters -->
  <div class="flex flex-wrap items-end gap-4 p-4 border rounded-lg bg-muted/30">
    <!-- Company Select -->
    <div class="flex flex-col gap-1.5 min-w-[200px]">
      <label class="text-sm font-medium">{t('monitoring.company')}</label>
      <Select.Root type="single" bind:value={selectedCompanyId}>
        <Select.Trigger class="w-full">
          <Select.Value placeholder={t('monitoring.selectCompany')} />
        </Select.Trigger>
        <Select.Content>
          {#each companies as company}
            <Select.Item value={String(company.id)}>{company.name}</Select.Item>
          {/each}
        </Select.Content>
      </Select.Root>
    </div>

    <!-- Date From -->
    <div class="flex flex-col gap-1.5">
      <label class="text-sm font-medium">{t('monitoring.dateFrom')}</label>
      <input
        type="date"
        bind:value={dateFrom}
        class="h-9 rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs focus:border-ring focus:ring-ring/50 focus:ring-[3px] outline-none"
      />
    </div>

    <!-- Date To -->
    <div class="flex flex-col gap-1.5">
      <label class="text-sm font-medium">{t('monitoring.dateTo')}</label>
      <input
        type="date"
        bind:value={dateTo}
        class="h-9 rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs focus:border-ring focus:ring-ring/50 focus:ring-[3px] outline-none"
      />
    </div>

    <!-- Actions -->
    <div class="flex gap-2">
      <Button onclick={fetchResults} disabled={!selectedCompanyId || loading}>
        {loading ? t('common.loading') : t('monitoring.analyze')}
      </Button>
      <Button variant="outline" onclick={triggerScan} disabled={!selectedCompanyId || scanLoading}>
        {scanLoading ? t('monitoring.scanning') : t('monitoring.runScan')}
      </Button>
    </div>
  </div>

  <!-- Error -->
  {#if error}
    <p class="text-sm text-destructive">{error}</p>
  {/if}

  <!-- Summary Cards -->
  {#if summary}
    <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
      <div class="p-4 border rounded-lg">
        <p class="text-sm text-muted-foreground">Official</p>
        <p class="text-2xl font-bold text-green-600">{summary.distribution.official.count}</p>
        <p class="text-xs text-muted-foreground">{summary.distribution.official.percent}%</p>
      </div>
      <div class="p-4 border rounded-lg">
        <p class="text-sm text-muted-foreground">Affiliate</p>
        <p class="text-2xl font-bold text-blue-600">{summary.distribution.affiliate.count}</p>
        <p class="text-xs text-muted-foreground">{summary.distribution.affiliate.percent}%</p>
      </div>
      <div class="p-4 border rounded-lg">
        <p class="text-sm text-muted-foreground">Competitor</p>
        <p class="text-2xl font-bold text-red-600">{summary.distribution.competitor.count}</p>
        <p class="text-xs text-muted-foreground">{summary.distribution.competitor.percent}%</p>
      </div>
      <div class="p-4 border rounded-lg">
        <p class="text-sm text-muted-foreground">Competitor Affiliate</p>
        <p class="text-2xl font-bold text-orange-500">{summary.distribution.competitor_affiliate.count}</p>
        <p class="text-xs text-muted-foreground">{summary.distribution.competitor_affiliate.percent}%</p>
      </div>
      <div class="p-4 border rounded-lg">
        <p class="text-sm text-muted-foreground">Unknown</p>
        <p class="text-2xl font-bold text-gray-500">{summary.distribution.unknown.count}</p>
        <p class="text-xs text-muted-foreground">{summary.distribution.unknown.percent}%</p>
      </div>
    </div>
  {/if}

  <!-- Results Table -->
  {#if results.length > 0}
    <div class="rounded-lg border">
      <Table.Table>
        <Table.TableHeader>
          <Table.TableRow class="hover:bg-transparent">
            <Table.TableHead class="w-12">#</Table.TableHead>
            <Table.TableHead>{t('monitoring.domain')}</Table.TableHead>
            <Table.TableHead>{t('monitoring.url')}</Table.TableHead>
            <Table.TableHead>{t('monitoring.redirectUrl')}</Table.TableHead>
            <Table.TableHead>{t('monitoring.category')}</Table.TableHead>
            <Table.TableHead>{t('monitoring.date')}</Table.TableHead>
          </Table.TableRow>
        </Table.TableHeader>
        <Table.TableBody>
          {#each results as result}
            <Table.TableRow>
              <Table.TableCell class="font-mono text-muted-foreground">
                {result.position ?? '—'}
              </Table.TableCell>
              <Table.TableCell class="font-medium">
                {getDomain(result.siteUrl)}
              </Table.TableCell>
              <Table.TableCell class="max-w-[250px] truncate">
                <a href={result.siteUrl} target="_blank" class="text-blue-600 hover:underline text-sm">
                  {result.siteUrl}
                </a>
              </Table.TableCell>
              <Table.TableCell class="max-w-[200px] truncate text-sm text-muted-foreground">
                {#if result.redirectUrl}
                  <a href={result.redirectUrl} target="_blank" class="hover:underline">
                    {getDomain(result.redirectUrl)}
                  </a>
                {:else}
                  —
                {/if}
              </Table.TableCell>
              <Table.TableCell>
                {#if result.classifications.length > 0}
                  {#each result.classifications as cl}
                    <Badge variant={categoryBadgeVariant(cl.category)}>
                      {categoryLabel(cl.category)}
                    </Badge>
                  {/each}
                {:else}
                  <Badge variant="outline">Pending</Badge>
                {/if}
              </Table.TableCell>
              <Table.TableCell class="text-sm text-muted-foreground">
                {formatDate(result.createdAt)}
              </Table.TableCell>
            </Table.TableRow>
          {/each}
        </Table.TableBody>
      </Table.Table>
    </div>
  {:else if !loading && selectedCompanyId}
    <p class="text-sm text-muted-foreground">{t('common.noData')}</p>
  {/if}
</div>
