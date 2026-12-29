export interface DatabasePing {
  ping(): Promise<void>;
}

export interface HealthResult {
  status: "ok" | "degraded";
  database: "ok" | "unavailable";
}

export async function checkHealth(deps: {
  database: DatabasePing;
}): Promise<HealthResult> {
  try {
    await deps.database.ping();
    return { status: "ok", database: "ok" };
  } catch {
    // 原因のログは、DatabasePingを実装する側が残す。
    return { status: "degraded", database: "unavailable" };
  }
}
