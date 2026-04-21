import { Hono } from "hono";
import { db, users } from "@repo/db";
import { eq } from "drizzle-orm";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";

const userSchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
});

const usersRoute = new Hono()
  .get("/", async (c) => {
    const allUsers = await db.select().from(users);
    return c.json(allUsers);
  })
  .get("/:id", async (c) => {
    const id = Number(c.req.param("id"));
    const [user] = await db.select().from(users).where(eq(users.id, id));
    if (!user) return c.json({ error: "Not found" }, 404);
    return c.json(user);
  })
  .post("/", zValidator("json", userSchema), async (c) => {
    const body = c.req.valid("json");
    const [user] = await db.insert(users).values(body).returning();
    return c.json(user, 201);
  })
  .put("/:id", zValidator("json", userSchema), async (c) => {
    const id = Number(c.req.param("id"));
    const body = c.req.valid("json");
    const [user] = await db
      .update(users)
      .set(body)
      .where(eq(users.id, id))
      .returning();
    if (!user) return c.json({ error: "Not found" }, 404);
    return c.json(user);
  })
  .delete("/:id", async (c) => {
    const id = Number(c.req.param("id"));
    const [user] = await db
      .delete(users)
      .where(eq(users.id, id))
      .returning();
    if (!user) return c.json({ error: "Not found" }, 404);
    return c.json({ success: true });
  });

export { usersRoute };
