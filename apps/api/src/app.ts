import { Hono } from "hono";
import type { DatabasePing } from "./modules/health/application/check-health";
import { healthRoutes } from "./modules/health/presentation/routes";

export function createApp(deps: { database: DatabasePing }) {
  return new Hono()
    .route("/api/health", healthRoutes(deps))
    .notFound((c) => c.json({ error: { code: "not_found" } }, 404));
}
