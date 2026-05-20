/**
 * Classifier service — resolves redirects, classifies domains
 * relative to each company linked to the keyword.
 *
 * Classification logic (per pipeline.md):
 * 1. Domain matches company's official URLs → "official"
 * 2. Affiliate links/redirect patterns leading to company → "affiliate"
 * 3. Affiliate links/redirect patterns leading elsewhere → "competitor_affiliate"
 * 4. Site loaded but no connection to company → "competitor"
 * 4. No signal → null (unknown)
 *
 * Scraping is delegated to scraper.service.ts (Crawlee + Playwright).
 */

import {
  db,
  searchLogs,
  searchLogClassifications,
  companyKeywords,
  companies,
} from "@repo/db";
import { eq, inArray } from "drizzle-orm";
import { classifierLogger } from "./logger";
import { scrapeUrlsBatch, type PageData } from "./scraper.service";

// ─── Known-platform URL patterns ────────────────────────────────────────────────

/**
 * Some well-known platforms encode the company domain directly in their URL.
 * We can classify these without scraping (and avoid WAF blocks entirely).
 *
 * Returns a Category when the URL matches a known pattern, or `undefined`
 * when no pattern applies (fall through to scraping).
 */
function classifyByUrlPattern(
  siteUrl: string,
  normalizedOfficials: string[]
): Category | undefined {
  try {
    const parsed = new URL(siteUrl);
    const host = parsed.hostname.replace(/^www\./, "");
    const path = parsed.pathname;

    // ── Trustpilot: /review/<company-domain> ─────────────────────────────────
    // e.g. https://www.trustpilot.com/review/starcasino.be
    if (host === "trustpilot.com") {
      const m = /^\/review\/([^/?#]+)/.exec(path);
      if (m) {
        const reviewedDomain = m[1].replace(/^www\./, "");
        if (normalizedOfficials.includes(reviewedDomain)) {
          // Third-party review page with a known link to the company
          return "affiliate";
        }
        // Review page about a different brand
        return "competitor_affiliate";
      }
    }

    // ── Google Play Store: id=<package> ──────────────────────────────────────
    // e.g. https://play.google.com/store/apps/details?id=be.starcasino.mobileappclient
    if (host === "play.google.com" && path.startsWith("/store/apps/details")) {
      const appId = parsed.searchParams.get("id") ?? "";
      // Java package names are reverse-domain: starcasino.be → be.starcasino.*
      const reversedPrefixes = normalizedOfficials.map((d) =>
        d.split(".").reverse().join(".")
      );
      if (reversedPrefixes.some((prefix) => appId.startsWith(prefix)))
        return "official";
    }

    // ── Apple App Store: /app/<name>/id<number> ───────────────────────────────
    if (host === "apps.apple.com") {
      // Can't determine company from URL alone — fall through to scraping
      return undefined;
    }
  } catch {
    // Malformed URL — fall through to scraping
  }

  return undefined; // No pattern matched
}

// ─── Affiliate detection patterns ─────────────────────────────────────────────

const AFFILIATE_PARAMS = new Set([
  "btag", "aff_id", "affid", "clickid", "click_id",
  "tag", "ref", "tracker", "campaign", "pid", "siteid",
]);

const REDIRECT_PATH_PATTERNS = [
  "/go/", "/out/", "/visit/", "/redirect/", "/click/",
];

// ─── Redirect resolution ──────────────────────────────────────────────────────

/**
 * Follow HTTP redirects manually, return the final URL.
 * Used only for resolving affiliate/redirect links — not for page content.
 */
async function resolveRedirect(url: string, maxHops = 10): Promise<string> {
  let current = url;

  for (let i = 0; i < maxHops; i++) {
    try {
      const res = await fetch(current, {
        method: "HEAD",
        redirect: "manual",
        signal: AbortSignal.timeout(5000),
      });

      const location = res.headers.get("location");
      if (!location || res.status < 300 || res.status >= 400) {
        return current;
      }

      current = new URL(location, current).toString();
    } catch {
      return current;
    }
  }

  return current;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

type Category = "official" | "affiliate" | "competitor" | "competitor_affiliate" | null;

interface ClassificationResult {
  category: Category;
  redirectUrl: string | null;
}

function normalizeDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

function hasAffiliateParams(url: string): boolean {
  try {
    const parsed = new URL(url);
    for (const param of AFFILIATE_PARAMS) {
      if (parsed.searchParams.has(param)) return true;
    }
    return false;
  } catch {
    return false;
  }
}

function hasRedirectPattern(url: string): boolean {
  const lower = url.toLowerCase();
  return REDIRECT_PATH_PATTERNS.some((p) => lower.includes(p));
}

// ─── Classification logic ─────────────────────────────────────────────────────

/**
 * Classify a single search-result page relative to a company using
 * pre-scraped PageData (from Crawlee).
 */
async function classifyPage(
  siteUrl: string,
  officialDomains: string[],
  pageData: PageData | null
): Promise<ClassificationResult> {
  const pageDomain = normalizeDomain(siteUrl);

  const normalizedOfficials = officialDomains.map((d) =>
    d.replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/$/, "")
  );

  // Step 0: Zero-cost URL-pattern classification (handles WAF-blocked platforms)
  const patternCategory = classifyByUrlPattern(siteUrl, normalizedOfficials);
  if (patternCategory !== undefined) {
    classifierLogger.debug(
      { siteUrl, patternCategory },
      "Classified via URL pattern (no scraping needed)"
    );
    return { category: patternCategory, redirectUrl: null };
  }

  // Step 1: Domain is directly official
  if (normalizedOfficials.includes(pageDomain)) {
    return { category: "official", redirectUrl: null };
  }

  // No page data → crawler failed to load this URL
  if (!pageData) {
    return { category: null, redirectUrl: null };
  }

  const redirectUrl =
    pageData.finalUrl !== siteUrl ? pageData.finalUrl : null;

  // Step 2: Browser redirect landed on an official domain
  if (redirectUrl) {
    const redirectDomain = normalizeDomain(redirectUrl);
    if (normalizedOfficials.includes(redirectDomain)) {
      return { category: "affiliate", redirectUrl };
    }
  }

  // Step 2.5: Page has a direct outbound link to an official domain
  // (e.g. Trustpilot "Visit website" button, review aggregators, app stores)
  const directOfficialLink = pageData.links.find(
    (link) => normalizedOfficials.includes(normalizeDomain(link))
  );
  if (directOfficialLink) {
    return { category: "affiliate", redirectUrl };
  }

  // Step 3: Page contains affiliate-param links — resolve a sample
  const affiliateLinks = pageData.links.filter(
    (link) => hasAffiliateParams(link) || hasRedirectPattern(link)
  );

  if (affiliateLinks.length > 0) {
    const sampled = affiliateLinks.slice(0, 5);
    let brandHits = 0;
    let otherHits = 0;

    for (const link of sampled) {
      const finalDest = await resolveRedirect(link);
      const destDomain = normalizeDomain(finalDest);

      if (normalizedOfficials.includes(destDomain)) {
        brandHits++;
      } else if (destDomain && destDomain !== pageDomain) {
        otherHits++;
      }
    }

    if (brandHits > 0) return { category: "affiliate", redirectUrl };
    if (otherHits > 0) return { category: "competitor_affiliate", redirectUrl };
  }

  // Step 4: Redirect-path links without affiliate params
  const redirectPatternLinks = pageData.links.filter(
    (link) => hasRedirectPattern(link) && !hasAffiliateParams(link)
  );

  if (redirectPatternLinks.length > 0) {
    const sampled = redirectPatternLinks.slice(0, 3);
    for (const link of sampled) {
      const finalDest = await resolveRedirect(link);
      const destDomain = normalizeDomain(finalDest);

      if (normalizedOfficials.includes(destDomain)) {
        return { category: "affiliate", redirectUrl };
      }
      if (destDomain && destDomain !== pageDomain) {
        return { category: "competitor_affiliate", redirectUrl };
      }
    }
  }

  // Step 5: Page loaded but no connection to company → direct competitor
  return { category: "competitor", redirectUrl };
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Classify all search_log entries by their IDs.
 *
 * Flow:
 * 1. Load logs + linked companies from DB
 * 2. Scrape all unique URLs in one Crawlee batch (Playwright)
 * 3. Classify each log per linked company using scraped data
 * 4. Persist results to search_log_classifications
 */
export async function classifySearchLogs(searchLogIds: number[]): Promise<void> {
  if (searchLogIds.length === 0) return;

  // ── 1. Load logs ────────────────────────────────────────────────────────────
  const logs = await db
    .select()
    .from(searchLogs)
    .where(inArray(searchLogs.id, searchLogIds));

  const keywordIds = [...new Set(logs.map((l) => l.keywordId))];

  const companyLinks = await db
    .select({
      keywordId: companyKeywords.keywordId,
      companyId: companyKeywords.companyId,
    })
    .from(companyKeywords)
    .where(inArray(companyKeywords.keywordId, keywordIds));

  const companyIds = [...new Set(companyLinks.map((cl) => cl.companyId))];
  if (companyIds.length === 0) {
    classifierLogger.warn({ keywordIds }, "No companies linked to keywords");
    return;
  }

  const companiesList = await db
    .select()
    .from(companies)
    .where(inArray(companies.id, companyIds));

  const companyMap = new Map(companiesList.map((c) => [c.id, c]));

  const kwToCompanies = new Map<number, number[]>();
  for (const link of companyLinks) {
    const existing = kwToCompanies.get(link.keywordId) ?? [];
    existing.push(link.companyId);
    kwToCompanies.set(link.keywordId, existing);
  }

  // ── 2. Scrape all unique URLs in one Crawlee batch ──────────────────────────
  const uniqueUrls = [...new Set(logs.map((l) => l.siteUrl))];

  classifierLogger.info(
    { count: uniqueUrls.length },
    "Starting Crawlee batch scrape"
  );

  const pageDataMap = new Map<string, PageData>();
  await scrapeUrlsBatch(uniqueUrls, pageDataMap);

  classifierLogger.info(
    { scraped: pageDataMap.size, total: uniqueUrls.length },
    "Crawlee batch scrape complete"
  );

  // ── 3. Classify each log per company ────────────────────────────────────────
  for (const log of logs) {
    const linkedCompanyIds = kwToCompanies.get(log.keywordId) ?? [];
    const pageData = pageDataMap.get(log.siteUrl) ?? null;

    for (const companyId of linkedCompanyIds) {
      const company = companyMap.get(companyId);
      if (!company) continue;

      const officialDomains = (company.urls as string[]) ?? [];

      classifierLogger.info(
        { searchLogId: log.id, companyId, siteUrl: log.siteUrl },
        "Classifying page"
      );

      const result = await classifyPage(log.siteUrl, officialDomains, pageData);

      // Persist redirect_url on the log if newly discovered
      if (result.redirectUrl && !log.redirectUrl) {
        await db
          .update(searchLogs)
          .set({ redirectUrl: result.redirectUrl })
          .where(eq(searchLogs.id, log.id));
      }

      // Upsert classification
      await db
        .insert(searchLogClassifications)
        .values({ searchLogId: log.id, companyId, category: result.category })
        .onConflictDoUpdate({
          target: [
            searchLogClassifications.searchLogId,
            searchLogClassifications.companyId,
          ],
          set: {
            category: result.category,
            classifiedAt: new Date(),
          },
        });

      classifierLogger.info(
        { searchLogId: log.id, companyId, category: result.category },
        "Classification saved"
      );
    }
  }
}
