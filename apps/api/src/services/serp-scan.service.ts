/**
 * SERP Scan service — orchestrates search and stores results in search_logs.
 */

import { db, keywords, locations, searchLogs, companyKeywords } from "@repo/db";
import { eq } from "drizzle-orm";
import { searchGoogle } from "./google-scrape.service";
import { serpLogger } from "./logger";

export interface ScanResult {
  keywordId: number;
  searchLogIds: number[];
}

/**
 * Scan a single keyword: fetch SERP, save search_logs entries.
 * Returns IDs of created search_log rows.
 */
export async function scanKeyword(keywordId: number): Promise<ScanResult> {
  // Load keyword + location
  const [row] = await db
    .select({ keyword: keywords, location: locations })
    .from(keywords)
    .innerJoin(locations, eq(keywords.locationId, locations.id))
    .where(eq(keywords.id, keywordId));

  if (!row) {
    throw new Error(`Keyword ${keywordId} not found`);
  }

  const geo = "nl"; // derive from location if needed in future
  const results = await searchGoogle(row.keyword.query, geo);

  serpLogger.info(
    { keywordId, query: row.keyword.query, resultCount: results.length },
    "SERP results fetched"
  );

  const searchLogIds: number[] = [];

  for (const result of results) {
    const [inserted] = await db
      .insert(searchLogs)
      .values({
        keywordId,
        position: result.position,
        siteUrl: result.url,
        redirectUrl: null, // filled later by classifier
      })
      .returning({ id: searchLogs.id });

    searchLogIds.push(inserted.id);
  }

  serpLogger.info(
    { keywordId, logsCreated: searchLogIds.length },
    "Search logs saved"
  );

  return { keywordId, searchLogIds };
}

/**
 * Scan all keywords in the database.
 */
export async function scanAllKeywords(): Promise<ScanResult[]> {
  const allKeywords = await db.select({ id: keywords.id }).from(keywords);
  const results: ScanResult[] = [];

  for (const kw of allKeywords) {
    try {
      const result = await scanKeyword(kw.id);
      results.push(result);
    } catch (err) {
      serpLogger.error({ keywordId: kw.id, err }, "Failed to scan keyword");
    }
  }

  return results;
}
