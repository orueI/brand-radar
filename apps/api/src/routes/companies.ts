import { Hono } from "hono";
import { db, companies } from "@repo/db";
import { eq } from "drizzle-orm";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { companiesLogger, LogAction } from "../observability";

const companySchema = z.object({
  name: z.string().min(1),
  urls: z.array(z.string().url()).min(1),
});

const companiesRoute = new Hono()
  .get("/", async (c) => {
    companiesLogger.info({ action: LogAction.CompanyListFetched }, "Listing all companies");
    const allCompanies = await db.select().from(companies);
    return c.json(allCompanies);
  })
  .get("/:id", async (c) => {
    const id = Number(c.req.param("id"));
    const [company] = await db.select().from(companies).where(eq(companies.id, id));
    if (!company) {
      companiesLogger.warn({ action: LogAction.CompanyNotFound, companyId: id }, "Company not found");
      return c.json({ error: "Not found" }, 404);
    }
    return c.json(company);
  })
  .post("/", zValidator("json", companySchema), async (c) => {
    const body = c.req.valid("json");
    companiesLogger.info({ name: body.name }, "Creating company");
    const [company] = await db.insert(companies).values(body).returning();
    companiesLogger.info({ action: LogAction.CompanyCreated, companyId: company.id }, "Company created");
    return c.json(company, 201);
  })
  .put("/:id", zValidator("json", companySchema), async (c) => {
    const id = Number(c.req.param("id"));
    const body = c.req.valid("json");
    const [company] = await db
      .update(companies)
      .set(body)
      .where(eq(companies.id, id))
      .returning();
    if (!company) {
      companiesLogger.warn({ action: LogAction.CompanyNotFound, companyId: id }, "Company not found");
      return c.json({ error: "Not found" }, 404);
    }
    companiesLogger.info({ action: LogAction.CompanyUpdated, companyId: company.id }, "Company updated");
    return c.json(company);
  })
  .delete("/:id", async (c) => {
    const id = Number(c.req.param("id"));
    companiesLogger.info({ companyId: id }, "Deleting company");
    const [company] = await db
      .delete(companies)
      .where(eq(companies.id, id))
      .returning();
    if (!company) {
      companiesLogger.warn({ action: LogAction.CompanyNotFound, companyId: id }, "Company not found");
      return c.json({ error: "Not found" }, 404);
    }
    companiesLogger.info({ action: LogAction.CompanyDeleted, companyId: id }, "Company deleted");
    return c.json({ success: true });
  });

export { companiesRoute };
