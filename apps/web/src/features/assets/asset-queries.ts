import { assetsResponseSchema } from "@lifelog/contract";
import { queryOptions } from "@tanstack/react-query";
import { isNotFound, requestJson } from "../../lib/api-client";
import { checkGroup } from "../../lib/query-client";

export const assetsKey = (groupId: string) => ["assets", groupId];

/** すべての口座と、月ごとの金額。 */
export const assetsQuery = (groupId: string) =>
  queryOptions({
    queryKey: assetsKey(groupId),
    // 既定では、失敗してデータがないと読み直さない。画面は失敗しても残るので、いつも読み直す。
    refetchOnWindowFocus: true,
    // networkModeがalwaysだと、既定では通信が戻っても読み直さない。
    refetchOnReconnect: true,
    queryFn: async ({ client }) => {
      try {
        return await requestJson(`/api/groups/${groupId}/assets`, {
          schema: assetsResponseSchema,
        });
      } catch (error) {
        if (isNotFound(error)) checkGroup(client);
        throw error;
      }
    },
  });
