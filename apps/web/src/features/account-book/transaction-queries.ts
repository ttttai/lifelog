import { type Transaction, transactionSchema } from "@lifelog/contract";
import { queryOptions } from "@tanstack/react-query";
import { isNotFound, requestJson } from "../../lib/api-client";
import { checkGroup } from "../../lib/query-client";

/** 読み込み済みの、家計簿のすべて。 */
export const accountBookKey = (groupId: string) => ["account-book", groupId];
/** 読み込み済みの、すべての期間の明細。期間ごとのキーは、この後に続ける。 */
export const rangesKey = (groupId: string) => [
  ...accountBookKey(groupId),
  "ranges",
];
export const transactionKey = (groupId: string, transactionId: string) => [
  ...accountBookKey(groupId),
  "transaction",
  transactionId,
];

export const transactionsPath = (groupId: string) =>
  `/api/groups/${groupId}/transactions`;
export const transactionPath = (groupId: string, transactionId: string) =>
  `${transactionsPath(groupId)}/${encodeURIComponent(transactionId)}`;

/** 1件の支出か収入。削除されていればnull。 */
export const transactionQuery = (groupId: string, transactionId: string) =>
  queryOptions<Transaction | null>({
    queryKey: transactionKey(groupId, transactionId),
    queryFn: async ({ client }) => {
      try {
        return await requestJson(transactionPath(groupId, transactionId), {
          schema: transactionSchema,
        });
      } catch (error) {
        if (!isNotFound(error)) throw error;
        checkGroup(client);
        return null;
      }
    },
  });
