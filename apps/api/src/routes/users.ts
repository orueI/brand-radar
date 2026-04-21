import { Hono } from "hono";
import { db, users } from "@repo/db";
import { eq } from "drizzle-orm";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { usersLogger, LogAction } from "../observability";

const userSchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
});

const usersRoute = new Hono()
  .get("/", async (c) => {
    usersLogger.info({ action: LogAction.UserListFetched }, "Listing all users");
    const allUsers = await db.select().from(users);
    return c.json(allUsers);
  })
  .get("/:id", async (c) => {
    const id = Number(c.req.param("id"));
    const [user] = await db.select().from(users).where(eq(users.id, id));
    if (!user) {
      usersLogger.warn({ action: LogAction.UserNotFound, userId: id }, "User not found");
      return c.json({ error: "Not found" }, 404);
    }
    return c.json(user);
  })
  .post("/", zValidator("json", userSchema), async (c) => {
    const body = c.req.valid("json");
    usersLogger.info({ email: body.email }, "Creating user");
    const [user] = await db.insert(users).values(body).returning();
    usersLogger.info({ action: LogAction.UserCreated, userId: user.id }, "User created");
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
    if (!user) {
      usersLogger.warn({ action: LogAction.UserNotFound, userId: id }, "User not found");
      return c.json({ error: "Not found" }, 404);
    }
    usersLogger.info({ action: LogAction.UserUpdated, userId: user.id }, "User updated");
    return c.json(user);
  })
  .delete("/:id", async (c) => {
    const id = Number(c.req.param("id"));
    usersLogger.info({ userId: id }, "Deleting user");
    const [user] = await db
      .delete(users)
      .where(eq(users.id, id))
      .returning();
    if (!user) {
      usersLogger.warn({ action: LogAction.UserNotFound, userId: id }, "User not found");
      return c.json({ error: "Not found" }, 404);
    }
    usersLogger.info({ action: LogAction.UserDeleted, userId: id }, "User deleted");
    return c.json({ success: true });
  });

export { usersRoute };
