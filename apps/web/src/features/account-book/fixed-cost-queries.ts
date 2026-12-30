import {
  type FixedCostsResponse,
  fixedCostsResponseSchema,
} from "@lifelog/contract";
import { queryOptions } from "@tanstack/react-query";
import { isNotFound, requestJson } from "../../lib/api-client";
import { checkGroup } from "../../lib/query-client";
import { accountBookKey } from "./transaction-queries";

export const fixedCostsKey = (groupId: string) => [
  ...accountBookKey(groupId),
  "fixed-costs",
];

export const fixedCostsPath = (groupId: string) =>
  `/api/groups/${groupId}/fixed-costs`;
export const fixedCostPath = (groupId: string, fixedCostId: string) =>
  `${fixedCostsPath(groupId)}/${encodeURIComponent(fixedCostId)}`;

/** すべての固定費と変更の履歴。終わったものも含む。 */
export const fixedCostsQuery = (groupId: string) =>
  queryOptions<FixedCostsResponse>({
    queryKey: fixedCostsKey(groupId),
    // 画面は失敗しても残るので、期間の明細と同じように、いつも読み直す。
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    queryFn: async ({ client }) => {
      try {
        return await requestJson(fixedCostsPath(groupId), {
          schema: fixedCostsResponseSchema,
        });
      } catch (error) {
        if (isNotFound(error)) checkGroup(client);
        throw error;
      }
    },
  });
