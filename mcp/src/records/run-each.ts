import { errorMessage } from "../lifelog/error-message";
import { LoginRefused, LoginRequired, Unreachable } from "../lifelog/errors";

export type RecordResult = {
  index: number;
  id: string;
  status: "saved" | "deleted" | "already_exists" | "failed" | "not_run";
  message?: string;
};

/** 1件ずつ順に行う。続けても失敗するとわかるエラーなら、残りを行わない。 */
export async function runEach<Item extends { id: string }>(
  items: Item[],
  run: (item: Item) => Promise<RecordResult["status"]>,
): Promise<RecordResult[]> {
  const results: RecordResult[] = [];
  let stopped = false;
  for (const [index, item] of items.entries()) {
    const { id } = item;
    if (stopped) {
      results.push({ index, id, status: "not_run" });
      continue;
    }
    try {
      results.push({ index, id, status: await run(item) });
    } catch (error) {
      // 応答が届かなかっただけで、済んでいることがある。
      const message =
        error instanceof Unreachable
          ? "LifeLogにつながらず、済んだかどうかわかりません。一覧で確かめてから、残りを頼んでください"
          : errorMessage(error);
      results.push({ index, id, status: "failed", message });
      stopped =
        error instanceof Unreachable ||
        error instanceof LoginRequired ||
        error instanceof LoginRefused;
    }
  }
  return results;
}
