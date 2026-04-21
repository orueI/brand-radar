import { hc } from "hono/client";
import type { AppType } from "@repo/api";

const baseUrl = import.meta.env.DEV ? "http://localhost:3000" : "";

export const client = hc<AppType>(baseUrl);
