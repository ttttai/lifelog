import type { HealthResponse } from "@lifelog/contract";
import { Hono } from "hono";
import { checkHealth, type DatabasePing } from "../application/check-health";

export function healthRoutes(deps: { database: DatabasePing }) {
  return new Hono().get("/", async (c) => {
    const body: HealthResponse = await checkHealth(deps);
    return c.json(body, body.status === "ok" ? 200 : 503);
  });
}
