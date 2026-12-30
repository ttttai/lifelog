import { z } from "zod";
import type { Api } from "../lifelog/api";
import { errorMessage } from "../lifelog/error-message";
import { ApiError } from "../lifelog/errors";
import { needsConfirmation } from "./confirmation";
import { runEach } from "./run-each";

/** 了承をもらっていなければ、消すものの内容を返す。 */
export async function deleteRecords({
  api,
  path,
  ids,
  confirmed,
  warning,
  describe = async (id) =>
    api.get(
      await api.groupPath(`${path}/${encodeURIComponent(id)}`),
      z.unknown(),
    ),
}: {
  api: Api;
  /** グループの下のパス。 */
  path: string;
  ids: string[];
  confirmed: boolean;
  warning?: string;
  describe?: (id: string) => Promise<unknown>;
}) {
  const uniqueIds = [...new Set(ids)];
  if (!confirmed) {
    const records: unknown[] = [];
    for (const id of uniqueIds) {
      try {
        records.push({ id, record: await describe(id) });
      } catch (error) {
        if (!(error instanceof ApiError)) throw error;
        records.push({ id, message: errorMessage(error) });
      }
    }
    return needsConfirmation(records, warning);
  }
  const results = await runEach(
    uniqueIds.map((id) => ({ id })),
    async ({ id }) => {
      await api.delete(
        await api.groupPath(`${path}/${encodeURIComponent(id)}`),
      );
      return "deleted";
    },
  );
  return { status: "done" as const, results };
}
