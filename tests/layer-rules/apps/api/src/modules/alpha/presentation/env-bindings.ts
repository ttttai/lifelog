import { Hono } from "hono";

// @expect lint/style/noRestrictedGlobals
export const routes = new Hono<{ Bindings: Env }>().get("/", async (c) =>
  c.json(await c.env.DB.prepare("SELECT 1").first()),
);
