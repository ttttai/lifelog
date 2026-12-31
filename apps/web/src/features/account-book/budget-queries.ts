import {
  type Budget,
  type BudgetDraft,
  type BudgetsResponse,
  budgetSchema,
  budgetsResponseSchema,
  type YearMonth,
} from "@lifelog/contract";
import {
  queryOptions,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { isNotFound, requestJson } from "../../lib/api-client";
import { checkGroup } from "../../lib/query-client";
import { accountBookKey } from "./transaction-queries";

// カテゴリの名前や色が変わったときに、明細と一緒に読み直されるように、同じキーの下に置く。
const budgetsKey = (groupId: string) => [...accountBookKey(groupId), "budgets"];

const budgetsPath = (groupId: string) => `/api/groups/${groupId}/budgets`;

/** すべての月の予算。 */
export const budgetsQuery = (groupId: string) =>
  queryOptions<BudgetsResponse>({
    queryKey: budgetsKey(groupId),
    // 画面は失敗しても残るので、期間の明細と同じように、いつも読み直す。
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    queryFn: async ({ client }) => {
      try {
        return await requestJson(budgetsPath(groupId), {
          schema: budgetsResponseSchema,
        });
      } catch (error) {
        if (isNotFound(error)) checkGroup(client);
        throw error;
      }
    },
  });

/** その月から先の予算を決める。 */
export function useSaveBudget(groupId: string, month: YearMonth) {
  const client = useQueryClient();
  const queryKey = budgetsKey(groupId);
  return useMutation({
    mutationFn: (body: BudgetDraft) =>
      requestJson<Budget>(`${budgetsPath(groupId)}/${month}`, {
        method: "PUT",
        body,
        schema: budgetSchema,
      }),
    onSuccess: async (saved) => {
      // 保存する前に始まった読み込みに、古い内容で上書きされないようにする。
      await client.cancelQueries({ queryKey });
      client.setQueryData<BudgetsResponse>(
        queryKey,
        (data) =>
          data && {
            // 後の月の予算は、保存すると消える。
            budgets: [
              ...data.budgets.filter((each) => each.month < saved.month),
              saved,
            ],
          },
      );
    },
    onError: (error) => {
      if (isNotFound(error)) checkGroup(client);
    },
    // 失敗と伝わっても、サーバーでは済んでいることがあるので、いつも読み直す。
    onSettled: () => void client.invalidateQueries({ queryKey }),
  });
}
