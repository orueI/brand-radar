/**
 * Scraper service — Playwright-based page scraper.
 *
 * Uses Playwright (chromium) directly — compatible with Bun runtime.
 * Crawlee is incompatible with Bun v1.x due to a Bun lockfile bug in
 * multi-version tslib resolution (@@@N deduplication index path corruption).
 *
 * Features:
 * - One shared browser instance per batch (reused across pages)
 * - Configurable concurrency (parallel tabs)
 * - Per-page timeout and retry on transient failures
 * - Fingerprint evasion: realistic headers + --disable-blink-features=AutomationControlled
 */

import { chromium } from "playwright";
import { classifierLogger } from "./logger";

export interface CtaButton {
  /** Button/link text */
  text: string;
  /** Destination URL */
  href: string;
}

export interface PageData {
  /** Final URL after all browser-side redirects */
  finalUrl: string;
  /** All absolute outbound http(s) links found on the page */
  links: string[];
  /** Page <title> content */
  title: string;
  /** First <h1> text content */
  h1: string;
  /** Meta description */
  metaDescription: string;
  /** First 2000 chars of visible body text */
  bodyText: string;
  /** CTA buttons with their destination URLs */
  ctaButtons: CtaButton[];
}

const CONCURRENCY = 3;
const PAGE_TIMEOUT_MS = 30_000;
const MAX_RETRIES = 1;

/**
 * Scrape a batch of URLs using a shared Playwright browser.
 * Results are written into `resultsMap` keyed by the original request URL.
 *
 * @param urls        List of page URLs to scrape
 * @param resultsMap  Output map, populated with PageData per URL
 */
export async function scrapeUrlsBatch(
  urls: string[],
  resultsMap: Map<string, PageData>
): Promise<void> {
  if (urls.length === 0) return;

  const browser = await chromium.launch({
    headless: true,
    args: [
      "--disable-blink-features=AutomationControlled",
      "--no-sandbox",
      "--disable-dev-shm-usage",
    ],
  });

  classifierLogger.info(
    { count: urls.length, concurrency: CONCURRENCY },
    "Playwright batch scrape started"
  );

  try {
    // Process URLs with a sliding-window concurrency limit
    const queue = [...urls];
    const workers = Array.from({ length: CONCURRENCY }, () =>
      (async () => {
        while (queue.length > 0) {
          const url = queue.shift();
          if (!url) break;
          await scrapeOne(browser, url, resultsMap);
        }
      })()
    );
    await Promise.all(workers);
  } finally {
    await browser.close();
  }

  classifierLogger.info(
    { scraped: resultsMap.size, total: urls.length },
    "Playwright batch scrape complete"
  );
}

/**
 * Scrape a single URL with retry.
 * On success writes into resultsMap; on failure logs a warning (null result).
 */
async function scrapeOne(
  browser: Awaited<ReturnType<typeof chromium.launch>>,
  url: string,
  resultsMap: Map<string, PageData>
): Promise<void> {
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    const page = await browser.newPage();

    try {
      // Realistic browser headers
      await page.setExtraHTTPHeaders({
        "Accept-Language": "en-US,en;q=0.9",
        Accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
      });

      await page.goto(url, {
        waitUntil: "networkidle",
        timeout: PAGE_TIMEOUT_MS,
      });

      const finalUrl = page.url();

      const pageContent = await page.evaluate((): {
        links: string[];
        title: string;
        h1: string;
        metaDescription: string;
        bodyText: string;
        ctaButtons: { text: string; href: string }[];
      } => {
        // All outbound links
        const links = Array.from(document.querySelectorAll("a[href]"))
          .map((a) => (a as HTMLAnchorElement).href)
          .filter((href) => href.startsWith("http"));

        // Title
        const title = document.title || "";

        // First H1
        const h1El = document.querySelector("h1");
        const h1 = h1El?.textContent?.trim() || "";

        // Meta description
        const metaEl = document.querySelector('meta[name="description"]');
        const metaDescription = metaEl?.getAttribute("content") || "";

        // Body text (first 2000 chars, visible text only)
        const bodyText = (document.body?.innerText || "").slice(0, 2000);

        // CTA buttons — links/buttons with casino/affiliate-style text
        const ctaSelectors = [
          'a[class*="btn"]',
          'a[class*="cta"]',
          'a[class*="button"]',
          'a[class*="play"]',
          'a[class*="visit"]',
          'a[class*="bonus"]',
          '[class*="btn"] a',
          '[class*="cta"] a',
          '[class*="button"] a',
        ];
        const ctaElements = new Set<Element>();
        for (const sel of ctaSelectors) {
          document.querySelectorAll(sel).forEach((el) => ctaElements.add(el));
        }
        // Also grab links with action-oriented text
        document.querySelectorAll("a[href]").forEach((a) => {
          const text = (a.textContent || "").trim().toLowerCase();
          const actionWords = ["play", "visit", "claim", "join", "sign up", "register", "get bonus", "speel", "bezoek"];
          if (actionWords.some((w) => text.includes(w))) {
            ctaElements.add(a);
          }
        });

        const ctaButtons: { text: string; href: string }[] = [];
        ctaElements.forEach((el) => {
          const anchor = el.tagName === "A" ? el : el.querySelector("a");
          if (anchor) {
            const href = (anchor as HTMLAnchorElement).href;
            const text = (anchor.textContent || "").trim();
            if (href?.startsWith("http") && text) {
              ctaButtons.push({ text, href });
            }
          }
        });

        return { links, title, h1, metaDescription, bodyText, ctaButtons };
      });

      resultsMap.set(url, {
        finalUrl,
        links: pageContent.links,
        title: pageContent.title,
        h1: pageContent.h1,
        metaDescription: pageContent.metaDescription,
        bodyText: pageContent.bodyText,
        ctaButtons: pageContent.ctaButtons,
      });

      classifierLogger.debug(
        { url, finalUrl, linkCount: links.length },
        "Playwright scraped page"
      );

      return; // success — exit retry loop
    } catch (err) {
      if (attempt < MAX_RETRIES) {
        classifierLogger.debug(
          { url, attempt, err },
          "Playwright page error — retrying"
        );
      } else {
        classifierLogger.warn(
          { url, err },
          "Playwright failed to scrape page — will classify as null"
        );
      }
    } finally {
      await page.close().catch(() => {});
    }
  }
}

/**
 * Convenience wrapper — scrape a single URL.
 * Returns null if the page could not be loaded.
 */
export async function scrapeSinglePage(url: string): Promise<PageData | null> {
  const map = new Map<string, PageData>();
  await scrapeUrlsBatch([url], map);
  return map.get(url) ?? null;
}
