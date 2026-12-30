import { monthlyTotalsResponseSchema } from "@lifelog/contract";
import { queryOptions } from "@tanstack/react-query";
import { isNotFound, requestJson } from "../../lib/api-client";
import { checkGroup } from "../../lib/query-client";

/** その年の、月ごとの支出と収入。 */
export const monthlyTotalsQuery = (groupId: string, year: number) =>
  queryOptions({
    queryKey: ["monthlyTotals", groupId, year],
    // 既定では、失敗してデータがないと読み直さない。画面は失敗しても残るので、いつも読み直す。
    refetchOnWindowFocus: true,
    // networkModeがalwaysだと、既定では通信が戻っても読み直さない。
    refetchOnReconnect: true,
    queryFn: async ({ client }) => {
      try {
        return await requestJson(
          `/api/groups/${groupId}/monthly-totals?year=${year}`,
          { schema: monthlyTotalsResponseSchema },
        );
      } catch (error) {
        if (isNotFound(error)) checkGroup(client);
        throw error;
      }
    },
  });
