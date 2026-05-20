<script lang="ts">
  import { client } from '../lib/api';
  import { Button } from '../lib/components/ui/button/index.js';
  import * as Select from '../lib/components/ui/select/index.js';
  import * as Table from '../lib/components/ui/table/index.js';
  import { Badge } from '../lib/components/ui/badge/index.js';
  import { t } from '../lib/i18n';
  import { Chart, LineController, LineElement, PointElement, LinearScale, CategoryScale, Tooltip, Legend, Filler } from 'chart.js';

  Chart.register(LineController, LineElement, PointElement, LinearScale, CategoryScale, Tooltip, Legend, Filler);

  interface Company {
    id: number;
    name: string;
    urls: string[];
  }

  interface Keyword {
    id: number;
    query: string;
    location: { id: number; name: string; canonicalName: string };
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
  let keywords = $state<Keyword[]>([]);
  let selectedCompanyId = $state<string>('');
  let selectedKeywordId = $state<string>('all');
  let results = $state<SearchResult[]>([]);
  let loading = $state(false);
  let scanLoading = $state(false);
  let refreshLoading = $state(false);
  let error = $state('');
  let currentSessionIndex = $state(0);

  // Group results into sessions (5-min threshold)
  let sessions = $derived.by(() => {
    if (results.length === 0) return [];
    const sorted = [...results].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    const sessionThreshold = 5 * 60 * 1000;
    const groups: SearchResult[][] = [];
    let currentGroup: SearchResult[] = [];
    let groupStart = 0;

    for (const r of sorted) {
      const time = new Date(r.createdAt).getTime();
      if (currentGroup.length === 0) {
        groupStart = time;
        currentGroup.push(r);
      } else if (groupStart - time <= sessionThreshold) {
        currentGroup.push(r);
      } else {
        groups.push(currentGroup);
        currentGroup = [r];
        groupStart = time;
      }
    }
    if (currentGroup.length > 0) groups.push(currentGroup);
    return groups;
  });

  // Current session results sorted by position
  let sessionResults = $derived.by(() => {
    if (sessions.length === 0) return [];
    const idx = Math.min(currentSessionIndex, sessions.length - 1);
    return [...sessions[idx]].sort((a, b) => (a.position ?? 999) - (b.position ?? 999));
  });

  let sessionDate = $derived.by(() => {
    if (sessionResults.length === 0) return null;
    return sessionResults[0].createdAt;
  });

  let canGoPrev = $derived(currentSessionIndex < sessions.length - 1);
  let canGoNext = $derived(currentSessionIndex > 0);

  function goToPrevSession() {
    if (canGoPrev) currentSessionIndex++;
  }
  function goToNextSession() {
    if (canGoNext) currentSessionIndex--;
  }

  // Reset session index when results change
  $effect(() => {
    // track results reference
    const _r = results;
    currentSessionIndex = 0;
  });

  // Compute summary from current session results
  let summary = $derived.by<Summary | null>(() => {
    if (sessionResults.length === 0) return null;
    const counts = { official: 0, affiliate: 0, competitor: 0, competitor_affiliate: 0, unknown: 0 };
    let total = 0;
    for (const r of sessionResults) {
      if (r.classifications.length > 0) {
        for (const cl of r.classifications) {
          total++;
          if (cl.category === 'official') counts.official++;
          else if (cl.category === 'affiliate') counts.affiliate++;
          else if (cl.category === 'competitor') counts.competitor++;
          else if (cl.category === 'competitor_affiliate') counts.competitor_affiliate++;
          else counts.unknown++;
        }
      } else {
        total++;
        counts.unknown++;
      }
    }
    const pct = (n: number) => total ? Math.round((n / total) * 100) : 0;
    return {
      total,
      distribution: {
        official: { count: counts.official, percent: pct(counts.official) },
        affiliate: { count: counts.affiliate, percent: pct(counts.affiliate) },
        competitor: { count: counts.competitor, percent: pct(counts.competitor) },
        competitor_affiliate: { count: counts.competitor_affiliate, percent: pct(counts.competitor_affiliate) },
        unknown: { count: counts.unknown, percent: pct(counts.unknown) },
      },
    };
  });

  // Compute stats for each session (for chart) — ordered oldest to newest
  interface SessionStats {
    date: string;
    official: number;
    affiliate: number;
    competitor: number;
    competitor_affiliate: number;
    unknown: number;
  }

  let sessionsStats = $derived.by<SessionStats[]>(() => {
    // sessions[0] is newest, so reverse for chart (left=oldest)
    return [...sessions].reverse().map(sessionGroup => {
      const counts = { official: 0, affiliate: 0, competitor: 0, competitor_affiliate: 0, unknown: 0 };
      let total = 0;
      for (const r of sessionGroup) {
        if (r.classifications.length > 0) {
          for (const cl of r.classifications) {
            total++;
            if (cl.category === 'official') counts.official++;
            else if (cl.category === 'affiliate') counts.affiliate++;
            else if (cl.category === 'competitor') counts.competitor++;
            else if (cl.category === 'competitor_affiliate') counts.competitor_affiliate++;
            else counts.unknown++;
          }
        } else {
          total++;
          counts.unknown++;
        }
      }
      const pct = (n: number) => total ? Math.round((n / total) * 100) : 0;
      return {
        date: new Date(sessionGroup[0].createdAt).toLocaleDateString(),
        official: pct(counts.official),
        affiliate: pct(counts.affiliate),
        competitor: pct(counts.competitor),
        competitor_affiliate: pct(counts.competitor_affiliate),
        unknown: pct(counts.unknown),
      };
    });
  });

  // Chart canvas and instance
  let chartCanvas = $state<HTMLCanvasElement | null>(null);
  let chartInstance: Chart | null = null;

  function buildChart() {
    if (!chartCanvas || sessionsStats.length === 0) {
      if (chartInstance) { chartInstance.destroy(); chartInstance = null; }
      return;
    }

    const labels = sessionsStats.map(s => s.date);
    const datasets = [
      { label: 'Official', data: sessionsStats.map(s => s.official), borderColor: '#16a34a', backgroundColor: '#16a34a22', tension: 0.3, pointRadius: 5, pointHoverRadius: 8 },
      { label: 'Affiliate', data: sessionsStats.map(s => s.affiliate), borderColor: '#2563eb', backgroundColor: '#2563eb22', tension: 0.3, pointRadius: 5, pointHoverRadius: 8 },
      { label: 'Competitor', data: sessionsStats.map(s => s.competitor), borderColor: '#dc2626', backgroundColor: '#dc262622', tension: 0.3, pointRadius: 5, pointHoverRadius: 8 },
      { label: 'Comp. Affiliate', data: sessionsStats.map(s => s.competitor_affiliate), borderColor: '#f97316', backgroundColor: '#f9731622', tension: 0.3, pointRadius: 5, pointHoverRadius: 8 },
      { label: 'Unknown', data: sessionsStats.map(s => s.unknown), borderColor: '#6b7280', backgroundColor: '#6b728022', tension: 0.3, pointRadius: 5, pointHoverRadius: 8 },
    ];

    if (chartInstance) {
      chartInstance.data.labels = labels;
      chartInstance.data.datasets.forEach((ds, i) => { ds.data = datasets[i].data; });
      chartInstance.update();
      return;
    }

    chartInstance = new Chart(chartCanvas, {
      type: 'line',
      data: { labels, datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        onClick: (_event, elements) => {
          if (elements.length > 0) {
            const chartIndex = elements[0].index; // index in chart (oldest=0)
            // Convert to sessionIndex (newest=0)
            currentSessionIndex = sessions.length - 1 - chartIndex;
          }
        },
        scales: {
          y: { min: 0, max: 100, ticks: { callback: (v) => v + '%' } },
        },
        plugins: {
          tooltip: { callbacks: { label: (ctx) => `${ctx.dataset.label}: ${ctx.parsed.y}%` } },
          legend: { position: 'bottom' },
        },
      },
    });
  }

  // Rebuild chart when stats change
  $effect(() => {
    const _stats = sessionsStats;
    const _canvas = chartCanvas;
    buildChart();
    return () => {
      if (chartInstance) { chartInstance.destroy(); chartInstance = null; }
    };
  });

  // Highlight current session point on chart
  $effect(() => {
    if (!chartInstance || sessions.length === 0) return;
    const chartIndex = sessions.length - 1 - currentSessionIndex;
    chartInstance.data.datasets.forEach((ds: any) => {
      const radii = new Array(sessions.length).fill(5);
      radii[chartIndex] = 10;
      ds.pointRadius = radii;
    });
    chartInstance.update('none');
  });

  // Selected company name for display
  let selectedCompanyName = $derived(
    companies.find(c => String(c.id) === selectedCompanyId)?.name ?? ''
  );

  function getBaseUrl(): string {
    return import.meta.env.DEV ? 'http://localhost:3000' : '';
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

  // Fetch keywords for selected company
  async function fetchKeywords() {
    if (!selectedCompanyId) {
      keywords = [];
      return;
    }
    try {
      const res = await fetch(`${getBaseUrl()}/api/keywords?companyId=${selectedCompanyId}`);
      if (res.ok) {
        keywords = await res.json();
      }
    } catch {
      keywords = [];
    }
  }

  // Fetch analytics results
  async function fetchResults() {
    if (!selectedCompanyId) return;
    loading = true;
    error = '';
    try {
      // Fetch results
      let resultsUrl: string;
      if (selectedKeywordId && selectedKeywordId !== 'all') {
        resultsUrl = `${getBaseUrl()}/api/monitoring/results/${selectedKeywordId}`;
      } else {
        resultsUrl = `${getBaseUrl()}/api/monitoring/results-by-company/${selectedCompanyId}`;
      }
      const resultsRes = await fetch(resultsUrl);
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

  // Track previous company to detect company changes
  let prevCompanyId = $state<string>('');

  // React to company change
  $effect(() => {
    const companyId = selectedCompanyId;
    if (companyId !== prevCompanyId) {
      prevCompanyId = companyId;
      if (companyId) {
        selectedKeywordId = 'all';
        fetchKeywords();
        fetchResults();
      } else {
        keywords = [];
        results = [];
      }
    }
  });

  // React to keyword change (only when keyword itself changes, not company)
  let prevKeywordId = $state<string>('all');
  $effect(() => {
    const kwId = selectedKeywordId;
    if (kwId !== prevKeywordId) {
      prevKeywordId = kwId;
      // Skip if this was triggered by company change resetting to 'all'
      if (selectedCompanyId && selectedCompanyId === prevCompanyId) {
        fetchResults();
      }
    }
  });

  // Refresh analytics (re-fetch current results)
  async function refreshAnalytics() {
    if (!selectedCompanyId) return;
    refreshLoading = true;
    await fetchResults();
    refreshLoading = false;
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
          {#if selectedCompanyName}
            <span>{selectedCompanyName}</span>
          {:else}
            <Select.Value placeholder={t('monitoring.selectCompany')} />
          {/if}
        </Select.Trigger>
        <Select.Content>
          {#each companies as company}
            <Select.Item value={String(company.id)}>{company.name}</Select.Item>
          {/each}
        </Select.Content>
      </Select.Root>
    </div>

    <!-- Keyword Select -->
    <div class="flex flex-col gap-1.5 min-w-[200px]">
      <label class="text-sm font-medium">{t('monitoring.keyword')}</label>
      <Select.Root type="single" bind:value={selectedKeywordId}>
        <Select.Trigger class="w-full">
          {#if selectedKeywordId === 'all'}
            <span>{t('monitoring.allKeywords')}</span>
          {:else}
            <span>{keywords.find(k => String(k.id) === selectedKeywordId)?.query ?? t('monitoring.selectKeyword')}</span>
          {/if}
        </Select.Trigger>
        <Select.Content>
          <Select.Item value="all">{t('monitoring.allKeywords')}</Select.Item>
          {#each keywords as kw}
            <Select.Item value={String(kw.id)}>{kw.query}</Select.Item>
          {/each}
        </Select.Content>
      </Select.Root>
    </div>

    <!-- Spacer to push button right -->
    <div class="flex-1"></div>

    <!-- Refresh analytics button -->
    <Button variant="outline" onclick={refreshAnalytics} disabled={!selectedCompanyId || refreshLoading}>
      {refreshLoading ? '…' : t('monitoring.refreshAnalytics')}
    </Button>

    <!-- Run Scan button on the right -->
    <Button variant="outline" onclick={triggerScan} disabled={!selectedCompanyId || scanLoading}>
      {scanLoading ? t('monitoring.scanning') : t('monitoring.runScan')}
    </Button>
  </div>

  <!-- Error -->
  {#if error}
    <p class="text-sm text-destructive">{error}</p>
  {/if}

  <!-- Session date header with navigation + Summary Cards + Results Table -->
  {#if sessionResults.length > 0}
    <!-- Trends Chart -->
    {#if sessions.length > 1}
      <div class="rounded-lg border p-4" style="height: 280px;">
        <canvas bind:this={chartCanvas}></canvas>
      </div>
    {/if}

    <!-- Session date header with navigation -->
    {#if sessionDate}
      <div class="flex items-center gap-3">
        <p class="text-sm text-muted-foreground font-medium">
          {t('monitoring.sessionDate')} {formatDate(sessionDate)}
        </p>
        <div class="flex items-center gap-1 ml-auto">
          <button
            onclick={goToPrevSession}
            disabled={!canGoPrev}
            class="inline-flex items-center justify-center h-7 w-7 rounded-md border border-input bg-transparent text-sm hover:bg-accent hover:text-accent-foreground disabled:opacity-50 disabled:pointer-events-none"
            aria-label="Previous session"
          >
            ←
          </button>
          <span class="text-xs text-muted-foreground min-w-[3rem] text-center">
            {sessions.length - currentSessionIndex} / {sessions.length}
          </span>
          <button
            onclick={goToNextSession}
            disabled={!canGoNext}
            class="inline-flex items-center justify-center h-7 w-7 rounded-md border border-input bg-transparent text-sm hover:bg-accent hover:text-accent-foreground disabled:opacity-50 disabled:pointer-events-none"
            aria-label="Next session"
          >
            →
          </button>
        </div>
      </div>
    {/if}

    <!-- Summary Cards -->
    {#if summary}
      <div class="grid grid-cols-2 md:grid-cols-5 gap-4">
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

    <div class="rounded-lg border">
      <Table.Table>
        <Table.TableHeader>
          <Table.TableRow class="hover:bg-transparent">
            <Table.TableHead class="w-12">#</Table.TableHead>
            <Table.TableHead>{t('monitoring.domain')}</Table.TableHead>
            <Table.TableHead>{t('monitoring.url')}</Table.TableHead>
            <Table.TableHead>{t('monitoring.redirectUrl')}</Table.TableHead>
            <Table.TableHead>{t('monitoring.category')}</Table.TableHead>
          </Table.TableRow>
        </Table.TableHeader>
        <Table.TableBody>
          {#each sessionResults as result}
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
            </Table.TableRow>
          {/each}
        </Table.TableBody>
      </Table.Table>
    </div>
  {:else if !loading && selectedCompanyId}
    <p class="text-sm text-muted-foreground">{t('common.noData')}</p>
  {/if}
</div>
