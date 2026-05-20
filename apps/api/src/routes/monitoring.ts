/**
 * SERP/Monitoring API routes — manual scan trigger + results retrieval.
 */

import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import {
  db,
  searchLogs,
  searchLogClassifications,
  companies,
  keywords,
  companyKeywords,
} from "@repo/db";
import { eq, desc, inArray, and, gte, lte } from "drizzle-orm";
import { scanKeyword, scanAllKeywords } from "../services/serp-scan.service";
import { classifySearchLogs } from "../services/classifier.service";
import { runFullPipeline } from "../services/scheduler.service";

function parseDateParam(value: string | undefined): Date | null {
  if (!value) return null;
  const d = new Date(value);
  return isNaN(d.getTime()) ? null : d;
}

export const monitoringRoute = new Hono()
  /**
   * POST /monitoring/scan — trigger scan for a specific keyword
   */
  .post(
    "/scan",
    zValidator("json", z.object({ keywordId: z.number().int().positive() })),
    async (c) => {
      const { keywordId } = c.req.valid("json");

      const result = await scanKeyword(keywordId);

      // Classify in background (non-blocking)
      classifySearchLogs(result.searchLogIds).catch(() => {});

      return c.json({
        message: "Scan started",
        keywordId,
        searchLogIds: result.searchLogIds,
      });
    }
  )
  /**
   * POST /monitoring/scan-company — trigger scan for all keywords of a company
   */
  .post(
    "/scan-company",
    zValidator("json", z.object({ companyId: z.number().int().positive() })),
    async (c) => {
      const { companyId } = c.req.valid("json");

      // Find all keywords linked to this company
      const links = await db
        .select({ keywordId: companyKeywords.keywordId })
        .from(companyKeywords)
        .where(eq(companyKeywords.companyId, companyId));

      const allLogIds: number[] = [];
      for (const link of links) {
        try {
          const result = await scanKeyword(link.keywordId);
          allLogIds.push(...result.searchLogIds);
        } catch {}
      }

      // Classify in background
      classifySearchLogs(allLogIds).catch(() => {});

      return c.json({
        message: "Scan started for company",
        companyId,
        searchLogIds: allLogIds,
      });
    }
  )
  /**
   * POST /monitoring/scan-all — trigger scan for all keywords
   */
  .post("/scan-all", async (c) => {
    runFullPipeline().catch(() => {});
    return c.json({ message: "Full pipeline triggered" });
  })
  /**
   * GET /monitoring/results/:keywordId — get latest results with classifications
   */
  .get("/results/:keywordId", async (c) => {
    const keywordId = Number(c.req.param("keywordId"));

    const logs = await db
      .select()
      .from(searchLogs)
      .where(eq(searchLogs.keywordId, keywordId))
      .orderBy(desc(searchLogs.createdAt), searchLogs.position)
      .limit(100);

    if (logs.length === 0) {
      return c.json({ results: [] });
    }

    const logIds = logs.map((l) => l.id);
    const classifications = await db
      .select()
      .from(searchLogClassifications)
      .where(inArray(searchLogClassifications.searchLogId, logIds));

    const results = logs.map((log) => ({
      ...log,
      classifications: classifications
        .filter((cl) => cl.searchLogId === log.id)
        .map((cl) => ({
          companyId: cl.companyId,
          category: cl.category,
          classifiedAt: cl.classifiedAt,
        })),
    }));

    return c.json({ results });
  })
  /**
   * GET /monitoring/results-by-company/:companyId — search results filtered by company and date
   */
  .get("/results-by-company/:companyId", async (c) => {
    const companyId = Number(c.req.param("companyId"));
    const from = parseDateParam(c.req.query("from"));
    const to = parseDateParam(c.req.query("to"));

    // Find keywords linked to this company
    const links = await db
      .select({ keywordId: companyKeywords.keywordId })
      .from(companyKeywords)
      .where(eq(companyKeywords.companyId, companyId));

    if (links.length === 0) {
      return c.json({ results: [] });
    }

    const keywordIds = links.map((l) => l.keywordId);

    // Build conditions
    const conditions: any[] = [inArray(searchLogs.keywordId, keywordIds)];
    if (from) conditions.push(gte(searchLogs.createdAt, from));
    if (to) {
      const toEnd = new Date(to);
      toEnd.setDate(toEnd.getDate() + 1);
      conditions.push(lte(searchLogs.createdAt, toEnd));
    }

    const logs = await db
      .select()
      .from(searchLogs)
      .where(and(...conditions))
      .orderBy(desc(searchLogs.createdAt), searchLogs.position)
      .limit(100);

    if (logs.length === 0) {
      return c.json({ results: [] });
    }

    // Get classifications for this company
    const logIds = logs.map((l) => l.id);
    const classifications = await db
      .select()
      .from(searchLogClassifications)
      .where(
        and(
          inArray(searchLogClassifications.searchLogId, logIds),
          eq(searchLogClassifications.companyId, companyId)
        )
      );

    const results = logs.map((log) => ({
      ...log,
      classifications: classifications
        .filter((cl) => cl.searchLogId === log.id)
        .map((cl) => ({
          companyId: cl.companyId,
          category: cl.category,
          classifiedAt: cl.classifiedAt,
        })),
    }));

    return c.json({ results });
  })
  /**
   * GET /monitoring/summary/:companyId — category distribution for a company (with date filter)
   */
  .get("/summary/:companyId", async (c) => {
    const companyId = Number(c.req.param("companyId"));
    const from = parseDateParam(c.req.query("from"));
    const to = parseDateParam(c.req.query("to"));

    const conditions: any[] = [eq(searchLogClassifications.companyId, companyId)];

    // If date filter, find relevant log ids first
    if (from || to) {
      const logConditions: any[] = [];
      if (from) logConditions.push(gte(searchLogs.createdAt, from));
      if (to) {
        const toEnd = new Date(to);
        toEnd.setDate(toEnd.getDate() + 1);
        logConditions.push(lte(searchLogs.createdAt, toEnd));
      }

      const filteredLogs = await db
        .select({ id: searchLogs.id })
        .from(searchLogs)
        .where(and(...logConditions));

      const logIds = filteredLogs.map((l) => l.id);
      if (logIds.length === 0) {
        return c.json({
          companyId,
          total: 0,
          distribution: {
            official: { count: 0, percent: 0 },
            affiliate: { count: 0, percent: 0 },
            competitor: { count: 0, percent: 0 },
            competitor_affiliate: { count: 0, percent: 0 },
            unknown: { count: 0, percent: 0 },
          },
        });
      }
      conditions.push(inArray(searchLogClassifications.searchLogId, logIds));
    }

    const classifications = await db
      .select()
      .from(searchLogClassifications)
      .where(and(...conditions));

    const total = classifications.length;
    const counts = { official: 0, affiliate: 0, competitor: 0, competitor_affiliate: 0, unknown: 0 };

    for (const cl of classifications) {
      if (cl.category === "official") counts.official++;
      else if (cl.category === "affiliate") counts.affiliate++;
      else if (cl.category === "competitor") counts.competitor++;
      else if (cl.category === "competitor_affiliate") counts.competitor_affiliate++;
      else counts.unknown++;
    }

    return c.json({
      companyId,
      total,
      distribution: {
        official: { count: counts.official, percent: total ? Math.round((counts.official / total) * 100) : 0 },
        affiliate: { count: counts.affiliate, percent: total ? Math.round((counts.affiliate / total) * 100) : 0 },
        competitor: { count: counts.competitor, percent: total ? Math.round((counts.competitor / total) * 100) : 0 },
        competitor_affiliate: { count: counts.competitor_affiliate, percent: total ? Math.round((counts.competitor_affiliate / total) * 100) : 0 },
        unknown: { count: counts.unknown, percent: total ? Math.round((counts.unknown / total) * 100) : 0 },
      },
    });
  });
