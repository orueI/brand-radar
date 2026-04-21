import { migrate } from "drizzle-orm/bun-sqlite/migrator";
import { db } from "./index";

migrate(db, { migrationsFolder: "./packages/db/drizzle" });
console.log("✅ Migrations applied successfully");
