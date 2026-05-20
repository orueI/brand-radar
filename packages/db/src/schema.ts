import { sqliteTable, text, integer, unique } from "drizzle-orm/sqlite-core";

// ─── Monitored Companies ──────────────────────────────────────────────────────

export const companies = sqliteTable("companies", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  urls: text("urls", { mode: "json" }).notNull().$type<string[]>(),
});

export type Company = typeof companies.$inferSelect;
export type NewCompany = typeof companies.$inferInsert;

// ─── Locations ────────────────────────────────────────────────────────────────

export const locations = sqliteTable("locations", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  latitude: text("latitude").notNull(),
  longitude: text("longitude").notNull(),
});

export type Location = typeof locations.$inferSelect;
export type NewLocation = typeof locations.$inferInsert;

// ─── Keywords ─────────────────────────────────────────────────────────────────

export const keywords = sqliteTable("keywords", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  query: text("query").notNull(),
  locationId: integer("location_id")
    .notNull()
    .references(() => locations.id),
});

export type Keyword = typeof keywords.$inferSelect;
export type NewKeyword = typeof keywords.$inferInsert;

// ─── Company–Keyword Link ─────────────────────────────────────────────────────

export const companyKeywords = sqliteTable("company_keywords", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  companyId: integer("company_id")
    .notNull()
    .references(() => companies.id),
  keywordId: integer("keyword_id")
    .notNull()
    .references(() => keywords.id),
});

export type CompanyKeyword = typeof companyKeywords.$inferSelect;
export type NewCompanyKeyword = typeof companyKeywords.$inferInsert;

// ─── Search Logs ──────────────────────────────────────────────────────────────

export const searchLogs = sqliteTable("search_logs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  keywordId: integer("keyword_id")
    .notNull()
    .references(() => keywords.id),
  position: integer("position"),
  siteUrl: text("site_url").notNull(),
  redirectUrl: text("redirect_url"),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export type SearchLog = typeof searchLogs.$inferSelect;
export type NewSearchLog = typeof searchLogs.$inferInsert;

// ─── Search Log Classifications ───────────────────────────────────────────────

export const searchLogClassifications = sqliteTable(
  "search_log_classifications",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    searchLogId: integer("search_log_id")
      .notNull()
      .references(() => searchLogs.id),
    companyId: integer("company_id")
      .notNull()
      .references(() => companies.id),
    category: text("category").$type<
      "official" | "affiliate" | "competitor" | "competitor_affiliate"
    >(),
    classifiedAt: integer("classified_at", { mode: "timestamp" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => ({
    uniqLogCompany: unique().on(table.searchLogId, table.companyId),
  })
);

export type SearchLogClassification =
  typeof searchLogClassifications.$inferSelect;
export type NewSearchLogClassification =
  typeof searchLogClassifications.$inferInsert;
