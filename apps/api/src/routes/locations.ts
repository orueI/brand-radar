import { Hono } from "hono";
import { db, locations } from "@repo/db";
import { eq } from "drizzle-orm";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { locationsLogger, LogAction } from "../observability";

const locationSchema = z.object({
  name: z.string().min(1),
  latitude: z.string().min(1),
  longitude: z.string().min(1),
});

const locationsRoute = new Hono()
  .get("/", async (c) => {
    locationsLogger.info({ action: LogAction.LocationListFetched }, "Listing all locations");
    const allLocations = await db.select().from(locations);
    return c.json(allLocations);
  })
  .get("/:id", async (c) => {
    const id = Number(c.req.param("id"));
    const [location] = await db.select().from(locations).where(eq(locations.id, id));
    if (!location) {
      locationsLogger.warn({ action: LogAction.LocationNotFound, locationId: id }, "Location not found");
      return c.json({ error: "Not found" }, 404);
    }
    return c.json(location);
  })
  .post("/", zValidator("json", locationSchema), async (c) => {
    const body = c.req.valid("json");
    locationsLogger.info({ name: body.name }, "Creating location");
    const [location] = await db.insert(locations).values(body).returning();
    locationsLogger.info({ action: LogAction.LocationCreated, locationId: location.id }, "Location created");
    return c.json(location, 201);
  })
  .put("/:id", zValidator("json", locationSchema), async (c) => {
    const id = Number(c.req.param("id"));
    const body = c.req.valid("json");
    const [location] = await db
      .update(locations)
      .set(body)
      .where(eq(locations.id, id))
      .returning();
    if (!location) {
      locationsLogger.warn({ action: LogAction.LocationNotFound, locationId: id }, "Location not found");
      return c.json({ error: "Not found" }, 404);
    }
    locationsLogger.info({ action: LogAction.LocationUpdated, locationId: location.id }, "Location updated");
    return c.json(location);
  })
  .delete("/:id", async (c) => {
    const id = Number(c.req.param("id"));
    locationsLogger.info({ locationId: id }, "Deleting location");
    const [location] = await db
      .delete(locations)
      .where(eq(locations.id, id))
      .returning();
    if (!location) {
      locationsLogger.warn({ action: LogAction.LocationNotFound, locationId: id }, "Location not found");
      return c.json({ error: "Not found" }, 404);
    }
    locationsLogger.info({ action: LogAction.LocationDeleted, locationId: id }, "Location deleted");
    return c.json({ success: true });
  });

export { locationsRoute };
