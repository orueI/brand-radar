/**
 * Classifier service — Multi-Signal Scoring classification system.
 *
 * Instead of sequential if-else, each signal contributes weighted scores
 * to category buckets. Final category = argmax(scores).
 *
 * Categories:
 * - official: Company's own website
 * - affiliate: Third-party site promoting/linking to the company
 * - competitor: Direct competitor with no connection to the company
 * - competitor_affiliate: Site using brand traffic to redirect to competitors
 *
 * Signals:
 * 1. Domain whitelist match → official
 * 2. URL pattern match (Trustpilot, Play Store, etc.) → varies
 * 3. Browser redirect to official domain → affiliate
 * 4. Direct outbound link to official domain → affiliate
 * 5. Affiliate params resolving to brand → affiliate
 * 6. Affiliate params resolving elsewhere → competitor_affiliate
 * 7. Content analysis (brand mentions in title/h1/body) → affiliate signal
 * 8. CTA buttons pointing to brand → affiliate
 * 9. CTA buttons pointing elsewhere with affiliate params → competitor_affiliate
 * 10. Domain name contains brand → affiliate signal
 * 11. No connection signals → competitor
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
import { scrapeUrlsBatch, type PageData, type CtaButton } from "./scraper.service";

// ─── Types ────────────────────────────────────────────────────────────────────

type Category = "official" | "affiliate" | "competitor" | "competitor_affiliate" | null;

interface SignalScores {
  official: number;
  affiliate: number;
  competitor: number;
  competitor_affiliate: number;
}

interface Signal {
  name: string;
  category: keyof SignalScores;
  weight: number;
  detail?: string;
}

interface ClassificationResult {
  category: Category;
  confidence: number;
  redirectUrl: string | null;
  signals: Signal[];
}

// ─── Signal Weights ───────────────────────────────────────────────────────────

const WEIGHTS = {
  DOMAIN_WHITELIST: 100,
  URL_PATTERN_OFFICIAL: 95,
  URL_PATTERN_AFFILIATE: 80,
  URL_PATTERN_COMPETITOR_AFF: 75,
  BROWSER_REDIRECT_TO_BRAND: 90,
  DIRECT_LINK_TO_BRAND: 60,
  AFFILIATE_PARAMS_TO_BRAND: 85,
  AFFILIATE_PARAMS_TO_OTHER: 85,
  REDIRECT_PATTERN_TO_BRAND: 75,
  REDIRECT_PATTERN_TO_OTHER: 70,
  BRAND_IN_TITLE: 35,
  BRAND_IN_H1: 30,
  BRAND_IN_BODY: 15,
  BRAND_IN_META: 20,
  BRAND_IN_DOMAIN: 20,
  CTA_TO_BRAND: 70,
  CTA_WITH_AFFILIATE_TO_BRAND: 80,
  CTA_WITH_AFFILIATE_TO_OTHER: 75,
  NO_CONNECTION_PENALTY: 40,
} as const;

// ─── Affiliate detection patterns ─────────────────────────────────────────────

const AFFILIATE_PARAMS = new Set([
  "btag", "aff_id", "affid", "clickid", "click_id",
  "tag", "ref", "tracker", "campaign", "pid", "siteid",
]);

const REDIRECT_PATH_PATTERNS = [
  "/go/", "/out/", "/visit/", "/redirect/", "/click/",
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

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

/**
 * Extract brand keywords from company name and domains for content matching.
 * e.g. "StarCasino" → ["starcasino", "star casino"]
 */
function extractBrandKeywords(companyName: string, officialDomains: string[]): string[] {
  const keywords: string[] = [];

  // Company name as-is (lowercased)
  const nameLower = companyName.toLowerCase().trim();
  keywords.push(nameLower);

  // Split camelCase / PascalCase: "StarCasino" → "star casino"
  const split = companyName.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();
  if (split !== nameLower) keywords.push(split);

  // Domain-derived keywords (without TLD)
  for (const domain of officialDomains) {
    const normalized = domain.replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "");
    const withoutTld = normalized.replace(/\.[a-z]{2,}$/, "");
    if (withoutTld && !keywords.includes(withoutTld)) {
      keywords.push(withoutTld);
    }
  }

  return keywords;
}

/**
 * Count brand mentions in text (case-insensitive).
 */
function countBrandMentions(text: string, brandKeywords: string[]): number {
  const lower = text.toLowerCase();
  let count = 0;
  for (const keyword of brandKeywords) {
    const regex = new RegExp(keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
    const matches = lower.match(regex);
    if (matches) count += matches.length;
  }
  return count;
}

/**
 * Check if domain name contains brand keyword.
 */
function domainContainsBrand(domain: string, brandKeywords: string[]): boolean {
  const domainLower = domain.toLowerCase();
  return brandKeywords.some((kw) => domainLower.includes(kw.replace(/\s/g, "")));
}

// ─── Redirect resolution ──────────────────────────────────────────────────────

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

// ─── Known-platform URL patterns ────────────────────────────────────────────────

function classifyByUrlPattern(
  siteUrl: string,
  normalizedOfficials: string[]
): { category: keyof SignalScores; weight: number } | undefined {
  try {
    const parsed = new URL(siteUrl);
    const host = parsed.hostname.replace(/^www\./, "");
    const path = parsed.pathname;

    // Trustpilot: /review/<company-domain>
    if (host === "trustpilot.com") {
      const m = /^\/review\/([^/?#]+)/.exec(path);
      if (m) {
        const reviewedDomain = m[1].replace(/^www\./, "");
        if (normalizedOfficials.includes(reviewedDomain)) {
          return { category: "affiliate", weight: WEIGHTS.URL_PATTERN_AFFILIATE };
        }
        return { category: "competitor_affiliate", weight: WEIGHTS.URL_PATTERN_COMPETITOR_AFF };
      }
    }

    // Google Play Store
    if (host === "play.google.com" && path.startsWith("/store/apps/details")) {
      const appId = parsed.searchParams.get("id") ?? "";
      const reversedPrefixes = normalizedOfficials.map((d) =>
        d.split(".").reverse().join(".")
      );
      if (reversedPrefixes.some((prefix) => appId.startsWith(prefix))) {
        return { category: "official", weight: WEIGHTS.URL_PATTERN_OFFICIAL };
      }
    }
  } catch {
    // Malformed URL
  }

  return undefined;
}

// ─── Multi-Signal Classification Engine ───────────────────────────────────────

async function classifyPage(
  siteUrl: string,
  companyName: string,
  officialDomains: string[],
  pageData: PageData | null
): Promise<ClassificationResult> {
  const signals: Signal[] = [];
  const scores: SignalScores = {
    official: 0,
    affiliate: 0,
    competitor: 0,
    competitor_affiliate: 0,
  };

  const pageDomain = normalizeDomain(siteUrl);
  const normalizedOfficials = officialDomains.map((d) =>
    d.replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/$/, "")
  );
  const brandKeywords = extractBrandKeywords(companyName, officialDomains);

  // ── Signal 1: Domain whitelist match ────────────────────────────────────────
  if (normalizedOfficials.includes(pageDomain)) {
    const signal: Signal = {
      name: "domain_whitelist",
      category: "official",
      weight: WEIGHTS.DOMAIN_WHITELIST,
      detail: `Domain ${pageDomain} matches official domains`,
    };
    signals.push(signal);
    scores.official += signal.weight;
    // Official is definitive — return immediately
    return {
      category: "official",
      confidence: 100,
      redirectUrl: null,
      signals,
    };
  }

  // ── Signal 2: URL pattern match ─────────────────────────────────────────────
  const patternResult = classifyByUrlPattern(siteUrl, normalizedOfficials);
  if (patternResult) {
    const signal: Signal = {
      name: "url_pattern",
      category: patternResult.category,
      weight: patternResult.weight,
      detail: `Known platform URL pattern detected`,
    };
    signals.push(signal);
    scores[patternResult.category] += signal.weight;
  }

  // If no page data, we can only use URL-based signals
  if (!pageData) {
    // ── Signal 10: Brand in domain name ─────────────────────────────────────
    if (domainContainsBrand(pageDomain, brandKeywords)) {
      const signal: Signal = {
        name: "brand_in_domain",
        category: "affiliate",
        weight: WEIGHTS.BRAND_IN_DOMAIN,
        detail: `Domain "${pageDomain}" contains brand keyword`,
      };
      signals.push(signal);
      scores.affiliate += signal.weight;
    }

    return finalizeClassification(scores, signals, null);
  }

  const redirectUrl = pageData.finalUrl !== siteUrl ? pageData.finalUrl : null;

  // ── Signal 3: Browser redirect to official domain ───────────────────────────
  if (redirectUrl) {
    const redirectDomain = normalizeDomain(redirectUrl);
    if (normalizedOfficials.includes(redirectDomain)) {
      const signal: Signal = {
        name: "browser_redirect_to_brand",
        category: "affiliate",
        weight: WEIGHTS.BROWSER_REDIRECT_TO_BRAND,
        detail: `Page redirected to official domain: ${redirectDomain}`,
      };
      signals.push(signal);
      scores.affiliate += signal.weight;
    }
  }

  // ── Signal 4: Direct outbound link to official domain ───────────────────────
  const directOfficialLinks = pageData.links.filter(
    (link) => normalizedOfficials.includes(normalizeDomain(link))
  );
  if (directOfficialLinks.length > 0) {
    const signal: Signal = {
      name: "direct_link_to_brand",
      category: "affiliate",
      weight: WEIGHTS.DIRECT_LINK_TO_BRAND,
      detail: `${directOfficialLinks.length} direct link(s) to official domain`,
    };
    signals.push(signal);
    scores.affiliate += signal.weight;
  }

  // ── Signal 5 & 6: Affiliate params in links → resolve destinations ──────────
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

    if (brandHits > 0) {
      const signal: Signal = {
        name: "affiliate_params_to_brand",
        category: "affiliate",
        weight: WEIGHTS.AFFILIATE_PARAMS_TO_BRAND,
        detail: `${brandHits}/${sampled.length} affiliate links resolve to brand`,
      };
      signals.push(signal);
      scores.affiliate += signal.weight;
    }
    if (otherHits > 0) {
      const signal: Signal = {
        name: "affiliate_params_to_other",
        category: "competitor_affiliate",
        weight: WEIGHTS.AFFILIATE_PARAMS_TO_OTHER,
        detail: `${otherHits}/${sampled.length} affiliate links resolve to other brands`,
      };
      signals.push(signal);
      scores.competitor_affiliate += signal.weight;
    }
  }

  // ── Signal 7: Content analysis — brand mentions ─────────────────────────────
  if (pageData.title) {
    const titleMentions = countBrandMentions(pageData.title, brandKeywords);
    if (titleMentions > 0) {
      const signal: Signal = {
        name: "brand_in_title",
        category: "affiliate",
        weight: WEIGHTS.BRAND_IN_TITLE,
        detail: `Brand mentioned ${titleMentions}x in page title: "${pageData.title.slice(0, 80)}"`,
      };
      signals.push(signal);
      scores.affiliate += signal.weight;
    }
  }

  if (pageData.h1) {
    const h1Mentions = countBrandMentions(pageData.h1, brandKeywords);
    if (h1Mentions > 0) {
      const signal: Signal = {
        name: "brand_in_h1",
        category: "affiliate",
        weight: WEIGHTS.BRAND_IN_H1,
        detail: `Brand mentioned ${h1Mentions}x in H1: "${pageData.h1.slice(0, 80)}"`,
      };
      signals.push(signal);
      scores.affiliate += signal.weight;
    }
  }

  if (pageData.metaDescription) {
    const metaMentions = countBrandMentions(pageData.metaDescription, brandKeywords);
    if (metaMentions > 0) {
      const signal: Signal = {
        name: "brand_in_meta",
        category: "affiliate",
        weight: WEIGHTS.BRAND_IN_META,
        detail: `Brand mentioned ${metaMentions}x in meta description`,
      };
      signals.push(signal);
      scores.affiliate += signal.weight;
    }
  }

  if (pageData.bodyText) {
    const bodyMentions = countBrandMentions(pageData.bodyText, brandKeywords);
    if (bodyMentions >= 2) {
      // Only count as signal if mentioned multiple times (avoid incidental mentions)
      const signal: Signal = {
        name: "brand_in_body",
        category: "affiliate",
        weight: Math.min(WEIGHTS.BRAND_IN_BODY * Math.ceil(bodyMentions / 3), 45),
        detail: `Brand mentioned ${bodyMentions}x in page body text`,
      };
      signals.push(signal);
      scores.affiliate += signal.weight;
    }
  }

  // ── Signal 8: CTA buttons analysis ─────────────────────────────────────────
  if (pageData.ctaButtons.length > 0) {
    const ctaToBrand: CtaButton[] = [];
    const ctaWithAffiliateToOther: CtaButton[] = [];
    const ctaWithAffiliateToBrand: CtaButton[] = [];

    for (const cta of pageData.ctaButtons) {
      const ctaDomain = normalizeDomain(cta.href);

      // CTA directly links to brand
      if (normalizedOfficials.includes(ctaDomain)) {
        ctaToBrand.push(cta);
        continue;
      }

      // CTA has affiliate params — resolve
      if (hasAffiliateParams(cta.href) || hasRedirectPattern(cta.href)) {
        const finalDest = await resolveRedirect(cta.href);
        const destDomain = normalizeDomain(finalDest);

        if (normalizedOfficials.includes(destDomain)) {
          ctaWithAffiliateToBrand.push(cta);
        } else if (destDomain && destDomain !== pageDomain) {
          ctaWithAffiliateToOther.push(cta);
        }
      }
    }

    if (ctaToBrand.length > 0) {
      const signal: Signal = {
        name: "cta_to_brand",
        category: "affiliate",
        weight: WEIGHTS.CTA_TO_BRAND,
        detail: `${ctaToBrand.length} CTA button(s) link directly to brand: "${ctaToBrand[0].text}"`,
      };
      signals.push(signal);
      scores.affiliate += signal.weight;
    }

    if (ctaWithAffiliateToBrand.length > 0) {
      const signal: Signal = {
        name: "cta_affiliate_to_brand",
        category: "affiliate",
        weight: WEIGHTS.CTA_WITH_AFFILIATE_TO_BRAND,
        detail: `${ctaWithAffiliateToBrand.length} CTA button(s) with affiliate links to brand`,
      };
      signals.push(signal);
      scores.affiliate += signal.weight;
    }

    if (ctaWithAffiliateToOther.length > 0) {
      const signal: Signal = {
        name: "cta_affiliate_to_other",
        category: "competitor_affiliate",
        weight: WEIGHTS.CTA_WITH_AFFILIATE_TO_OTHER,
        detail: `${ctaWithAffiliateToOther.length} CTA button(s) with affiliate links to other brands`,
      };
      signals.push(signal);
      scores.competitor_affiliate += signal.weight;
    }
  }

  // ── Signal 10: Brand in domain name ─────────────────────────────────────────
  if (domainContainsBrand(pageDomain, brandKeywords)) {
    const signal: Signal = {
      name: "brand_in_domain",
      category: "affiliate",
      weight: WEIGHTS.BRAND_IN_DOMAIN,
      detail: `Domain "${pageDomain}" contains brand keyword`,
    };
    signals.push(signal);
    scores.affiliate += signal.weight;
  }

  // ── Signal 11: No connection penalty → competitor ───────────────────────────
  // If no positive signals for affiliate or competitor_affiliate, push toward competitor
  const positiveAffiliateSignals = signals.filter(
    (s) => s.category === "affiliate" || s.category === "competitor_affiliate"
  );
  if (positiveAffiliateSignals.length === 0 && pageData) {
    const signal: Signal = {
      name: "no_connection",
      category: "competitor",
      weight: WEIGHTS.NO_CONNECTION_PENALTY,
      detail: "No signals connecting this page to the brand or affiliate networks",
    };
    signals.push(signal);
    scores.competitor += signal.weight;
  }

  return finalizeClassification(scores, signals, redirectUrl);
}

// ─── Score Finalization ───────────────────────────────────────────────────────

function finalizeClassification(
  scores: SignalScores,
  signals: Signal[],
  redirectUrl: string | null
): ClassificationResult {
  // Find the winning category
  const entries = Object.entries(scores) as [keyof SignalScores, number][];
  const maxScore = Math.max(...entries.map(([, v]) => v));

  if (maxScore === 0) {
    return { category: null, confidence: 0, redirectUrl, signals };
  }

  const winner = entries.find(([, v]) => v === maxScore)!;
  const totalScore = entries.reduce((sum, [, v]) => sum + v, 0);

  // Confidence: winner's share of total scores, normalized to 0-100
  const confidence = Math.round((winner[1] / Math.max(totalScore, 1)) * 100);

  return {
    category: winner[0] as Category,
    confidence,
    redirectUrl,
    signals,
  };
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Classify all search_log entries by their IDs.
 *
 * Flow:
 * 1. Load logs + linked companies from DB
 * 2. Scrape all unique URLs in one Playwright batch
 * 3. Classify each log per linked company using multi-signal scoring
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

  // ── 2. Scrape all unique URLs in one Playwright batch ──────────────────────
  const uniqueUrls = [...new Set(logs.map((l) => l.siteUrl))];

  classifierLogger.info(
    { count: uniqueUrls.length },
    "Starting Playwright batch scrape"
  );

  const pageDataMap = new Map<string, PageData>();
  await scrapeUrlsBatch(uniqueUrls, pageDataMap);

  classifierLogger.info(
    { scraped: pageDataMap.size, total: uniqueUrls.length },
    "Playwright batch scrape complete"
  );

  // ── 3. Classify each log per company (multi-signal scoring) ─────────────────
  for (const log of logs) {
    const linkedCompanyIds = kwToCompanies.get(log.keywordId) ?? [];
    const pageData = pageDataMap.get(log.siteUrl) ?? null;

    for (const companyId of linkedCompanyIds) {
      const company = companyMap.get(companyId);
      if (!company) continue;

      const officialDomains = (company.urls as string[]) ?? [];

      classifierLogger.info(
        { searchLogId: log.id, companyId, siteUrl: log.siteUrl },
        "Classifying page (multi-signal)"
      );

      const result = await classifyPage(
        log.siteUrl,
        company.name,
        officialDomains,
        pageData
      );

      classifierLogger.info(
        {
          searchLogId: log.id,
          companyId,
          category: result.category,
          confidence: result.confidence,
          signalCount: result.signals.length,
          signals: result.signals.map((s) => `${s.name}:${s.category}(${s.weight})`),
        },
        "Classification complete"
      );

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
    }
  }
}
