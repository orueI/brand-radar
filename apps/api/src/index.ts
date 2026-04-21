import { Hono } from "hono";
import { cors } from "hono/cors";
import { serveStatic } from "hono/bun";
import { pinoLogger } from "hono-pino";
import { usersRoute } from "./routes/users";
import { httpLogger, logger } from "./observability";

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
  .route("/users", usersRoute)
  .get("/health", (c) => c.json({ status: "ok", timestamp: Date.now() }));

// Serve static frontend in production
app.use("/*", serveStatic({ root: "./dist/apps/frontend" }));
app.use("/*", serveStatic({ root: "./dist/apps/frontend", path: "/index.html" }));

// Export type for RPC client
export type AppType = typeof apiRoutes;

const port = Number(process.env.PORT) || 3000;

logger.info(`🚀 Server running at http://localhost:${port}`);

export default {
  port,
  fetch: app.fetch,
};
