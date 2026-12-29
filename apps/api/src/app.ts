import { Hono } from "hono";
import type { DatabasePing } from "./modules/health/application/check-health";
import { healthRoutes } from "./modules/health/presentation/routes";
import { handleError } from "./shared/presentation/error-response";

export function createApp(deps: { database: DatabasePing }) {
  return new Hono()
    .route("/api/health", healthRoutes(deps))
    .onError(handleError)
    .notFound((c) => c.json({ error: { code: "not_found" } }, 404));
}
