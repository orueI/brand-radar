import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import { serveStatic } from "hono/bun";
import { usersRoute } from "./routes/users";

const app = new Hono();

// Middleware
app.use("*", logger());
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

console.log(`🚀 Server running at http://localhost:${port}`);

export default {
  port,
  fetch: app.fetch,
};
