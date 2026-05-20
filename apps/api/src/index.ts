import { Hono } from "hono";
import { cors } from "hono/cors";
import { serveStatic } from "hono/bun";
import { pinoLogger } from "hono-pino";
import { companiesRoute } from "./routes/companies";
import { keywordsRoute } from "./routes/keywords";
import { locationsRoute } from "./routes/locations";
import { monitoringRoute } from "./routes/monitoring";
import { httpLogger, logger } from "./observability";
import { startScheduler } from "./services/scheduler.service";
import { migrate } from "drizzle-orm/bun-sqlite/migrator";
import { db } from "@repo/db";

// Apply DB migrations on startup
migrate(db, { migrationsFolder: "./packages/db/drizzle" });
logger.info("✅ DB migrations applied");

const app = new Hono();

// Middleware
app.use(
  "*",
  pinoLogger({
    pino: httpLogger,
    http: { referRequestIdKey: "reqId" },
  })
);
app.use("/api/*", cors());

// API routes
const apiRoutes = app
  .basePath("/api")
  .route("/companies", companiesRoute)
  .route("/keywords", keywordsRoute)
  .route("/locations", locationsRoute)
  .route("/monitoring", monitoringRoute)
  .get("/health", (c) => c.json({ status: "ok", timestamp: Date.now() }));

// Serve static frontend in production
app.use("/*", serveStatic({ root: "./dist/apps/frontend" }));
app.use("/*", serveStatic({ root: "./dist/apps/frontend", path: "/index.html" }));

// Export type for RPC client
export type AppType = typeof apiRoutes;

const port = Number(process.env.PORT) || 3000;

logger.info(`🚀 Server running at http://localhost:${port}`);

// Start daily monitoring scheduler
startScheduler();

export default {
  port,
  fetch: app.fetch,
};
