import { expect, test, vi } from "vitest";
import { createD1DatabasePing } from "./d1-database-ping";

test("D1の失敗は原因をログに残して呼び出し元に伝える", async () => {
  const cause = new Error("down");
  const db = {
    prepare: () => ({
      run: async () => {
        throw cause;
      },
    }),
  } as unknown as D1Database;
  const log = vi.spyOn(console, "error").mockImplementation(() => {});

  await expect(createD1DatabasePing(db).ping()).rejects.toBe(cause);
  expect(log).toHaveBeenCalledWith("D1への接続確認に失敗しました", cause);

  log.mockRestore();
});
