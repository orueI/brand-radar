import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";

export const users = sqliteTable("users", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;

// ─── External Services ────────────────────────────────────────────────────────

export const externalServices = sqliteTable("external_services", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  baseUrl: text("base_url").notNull(),
  realApiKey: text("real_api_key").notNull(),
});

export type ExternalService = typeof externalServices.$inferSelect;
export type NewExternalService = typeof externalServices.$inferInsert;

// ─── Proxy Tokens ─────────────────────────────────────────────────────────────

export const proxyTokens = sqliteTable("proxy_tokens", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  serviceId: integer("service_id")
    .notNull()
    .references(() => externalServices.id),
  tokenValue: text("token_value").notNull().unique(),
  isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
});

export type ProxyToken = typeof proxyTokens.$inferSelect;
export type NewProxyToken = typeof proxyTokens.$inferInsert;

// ─── Usage Logs ───────────────────────────────────────────────────────────────

export const usageLogs = sqliteTable("usage_logs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  tokenId: integer("token_id")
    .notNull()
    .references(() => proxyTokens.id),
  requestTime: integer("request_time", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
  endpoint: text("endpoint").notNull(),
  statusCode: integer("status_code").notNull(),
});

export type UsageLog = typeof usageLogs.$inferSelect;
export type NewUsageLog = typeof usageLogs.$inferInsert;
