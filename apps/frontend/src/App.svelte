<script lang="ts">
  import * as Tabs from './lib/components/ui/tabs/index.js';
  import CompaniesPage from './components/CompaniesPage.svelte';
  import KeywordsPage from './components/KeywordsPage.svelte';
  import MonitoringPage from './components/MonitoringPage.svelte';
  import { t } from './lib/i18n';

  let activeTab = $state<'companies' | 'keywords' | 'monitoring'>('companies');
</script>

<div class="min-h-screen bg-background">
  <Tabs.Root value={activeTab} onValueChange={(v) => (activeTab = v as 'companies' | 'keywords' | 'monitoring')}>
    <div class="border-b bg-muted/40">
      <div class="px-4">
        <Tabs.List class="h-12 rounded-none bg-transparent p-0 gap-0">
          <Tabs.Trigger
            value="companies"
            class="rounded-none border-b-2 border-transparent px-5 pb-3 pt-3 text-xs font-medium uppercase tracking-wider data-[state=active]:border-foreground data-[state=active]:bg-transparent data-[state=active]:shadow-none"
          >
            {t('nav.companies')}
          </Tabs.Trigger>
          <Tabs.Trigger
            value="keywords"
            class="rounded-none border-b-2 border-transparent px-5 pb-3 pt-3 text-xs font-medium uppercase tracking-wider data-[state=active]:border-foreground data-[state=active]:bg-transparent data-[state=active]:shadow-none"
          >
            {t('nav.keywords')}
          </Tabs.Trigger>
          <Tabs.Trigger
            value="monitoring"
            class="rounded-none border-b-2 border-transparent px-5 pb-3 pt-3 text-xs font-medium uppercase tracking-wider data-[state=active]:border-foreground data-[state=active]:bg-transparent data-[state=active]:shadow-none"
          >
            {t('nav.monitoring')}
          </Tabs.Trigger>
        </Tabs.List>
      </div>
    </div>

    <Tabs.Content value="companies">
      <CompaniesPage />
    </Tabs.Content>
    <Tabs.Content value="keywords">
      <KeywordsPage />
    </Tabs.Content>
    <Tabs.Content value="monitoring">
      <MonitoringPage />
    </Tabs.Content>
  </Tabs.Root>
</div>
