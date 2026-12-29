import { healthResponseSchema } from "@lifelog/contract";
import { HealthStatus } from "../features/health/health-status";
import { requestJson } from "../lib/api-client";

const loadHealth = () =>
  requestJson("/api/health", { schema: healthResponseSchema });

export function App() {
  return (
    <main className="p-4">
      <h1 className="mb-2 text-2xl font-bold">LifeLog</h1>
      <HealthStatus load={loadHealth} />
    </main>
  );
}
