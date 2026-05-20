import { Hono } from "hono";
import { db, keywords, companyKeywords, locations } from "@repo/db";
import { eq } from "drizzle-orm";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { keywordsLogger, LogAction } from "../observability";

const keywordSchema = z.object({
  query: z.string().min(1),
  locationId: z.number().int().positive(),
});

const keywordsRoute = new Hono()
  // List all keywords (optionally filtered by companyId)
  .get("/", async (c) => {
    const companyId = Number(c.req.query("companyId"));
    if (!companyId) {
      keywordsLogger.info({ action: LogAction.KeywordListFetched }, "Listing all keywords");
      const allKeywords = await db
        .select({ id: keywords.id, query: keywords.query, location: locations })
        .from(keywords)
        .innerJoin(locations, eq(keywords.locationId, locations.id));
      return c.json(allKeywords);
    }
    keywordsLogger.info({ action: LogAction.KeywordListFetched, companyId }, "Listing keywords for company");
    const rows = await db
      .select({ id: keywords.id, query: keywords.query, location: locations })
      .from(companyKeywords)
      .innerJoin(keywords, eq(companyKeywords.keywordId, keywords.id))
      .innerJoin(locations, eq(keywords.locationId, locations.id))
      .where(eq(companyKeywords.companyId, companyId));
    return c.json(rows);
  })
  .get("/:id", async (c) => {
    const id = Number(c.req.param("id"));
    const [row] = await db
      .select({ id: keywords.id, query: keywords.query, location: locations })
      .from(keywords)
      .innerJoin(locations, eq(keywords.locationId, locations.id))
      .where(eq(keywords.id, id));
    if (!row) {
      keywordsLogger.warn({ action: LogAction.KeywordNotFound, keywordId: id }, "Keyword not found");
      return c.json({ error: "Not found" }, 404);
    }
    return c.json(row);
  })
  // Create keyword and link to company
  .post("/", zValidator("json", keywordSchema.extend({ companyId: z.number().int().positive() })), async (c) => {
    const { companyId, ...body } = c.req.valid("json");
    keywordsLogger.info({ query: body.query, locationId: body.locationId, companyId }, "Creating keyword");
    const [keyword] = await db.insert(keywords).values(body).returning();
    await db.insert(companyKeywords).values({ companyId, keywordId: keyword.id });
    keywordsLogger.info({ action: LogAction.KeywordCreated, keywordId: keyword.id, companyId }, "Keyword created and linked");
    return c.json(keyword, 201);
  })
  .put("/:id", zValidator("json", keywordSchema), async (c) => {
    const id = Number(c.req.param("id"));
    const body = c.req.valid("json");
    const [keyword] = await db
      .update(keywords)
      .set(body)
      .where(eq(keywords.id, id))
      .returning();
    if (!keyword) {
      keywordsLogger.warn({ action: LogAction.KeywordNotFound, keywordId: id }, "Keyword not found");
      return c.json({ error: "Not found" }, 404);
    }
    keywordsLogger.info({ action: LogAction.KeywordUpdated, keywordId: keyword.id }, "Keyword updated");
    return c.json(keyword);
  })
  .delete("/:id", async (c) => {
    const id = Number(c.req.param("id"));
    keywordsLogger.info({ keywordId: id }, "Deleting keyword");
    // Remove company links first
    await db.delete(companyKeywords).where(eq(companyKeywords.keywordId, id));
    const [keyword] = await db
      .delete(keywords)
      .where(eq(keywords.id, id))
      .returning();
    if (!keyword) {
      keywordsLogger.warn({ action: LogAction.KeywordNotFound, keywordId: id }, "Keyword not found");
      return c.json({ error: "Not found" }, 404);
    }
    keywordsLogger.info({ action: LogAction.KeywordDeleted, keywordId: id }, "Keyword deleted");
    return c.json({ success: true });
  });

export { keywordsRoute };
