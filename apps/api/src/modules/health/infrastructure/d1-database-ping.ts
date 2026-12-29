import type { DatabasePing } from "../application/check-health";

export function createD1DatabasePing(db: D1Database): DatabasePing {
  return {
    async ping() {
      try {
        await db.prepare("SELECT 1").run();
      } catch (error) {
        console.error("D1への接続確認に失敗しました", error);
        throw error;
      }
    },
  };
}
