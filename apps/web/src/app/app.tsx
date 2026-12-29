import { healthResponseSchema } from "@lifelog/contract";
import { HealthStatus } from "../features/health/health-status";
import { fetchJson } from "../lib/api-client";

const loadHealth = () => fetchJson("/api/health", healthResponseSchema);

export function App() {
  return (
    <main className="p-4">
      <h1 className="mb-2 text-2xl font-bold">LifeLog</h1>
      <HealthStatus load={loadHealth} />
    </main>
  );
}
