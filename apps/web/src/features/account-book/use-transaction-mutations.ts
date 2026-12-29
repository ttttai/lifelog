import {
  type NewRecord,
  type Transaction,
  type TransactionDraft,
  transactionSchema,
} from "@lifelog/contract";
import {
  type QueryClient,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { z } from "zod";
import { isNotFound, requestJson } from "../../lib/api-client";
import { checkGroup } from "../../lib/query-client";
import {
  accountBookKey,
  rangesKey,
  transactionKey,
  transactionPath,
  transactionsPath,
} from "./transaction-queries";

async function applyChange(
  client: QueryClient,
  groupId: string,
  transactionId: string,
  transaction: Transaction | null,
) {
  // 保存する前に始まった読み込みに、古い内容で上書きされないようにする。
  await client.cancelQueries({ queryKey: accountBookKey(groupId) });
  client.setQueryData(transactionKey(groupId, transactionId), transaction);
}

// 失敗と伝わっても、サーバーでは済んでいることがあるので、いつも読み直す。
const reloadRanges = (client: QueryClient, groupId: string) =>
  void client.invalidateQueries({ queryKey: rangesKey(groupId) });

/** 固定費か、支出と収入のカテゴリが変わったときに使う。明細には、固定費も、カテゴリの名前と色も入っている。 */
export function useReloadAccountBook(groupId: string) {
  const client = useQueryClient();
  return () =>
    void client.invalidateQueries({ queryKey: accountBookKey(groupId) });
}

// 相手が先に削除していたら、削除された記録として扱う。
async function markDeleted(
  client: QueryClient,
  groupId: string,
  transactionId: string,
) {
  await applyChange(client, groupId, transactionId, null);
  checkGroup(client);
}

export function useCreateTransaction(groupId: string, onCreated?: () => void) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: NewRecord<TransactionDraft>) =>
      requestJson(transactionsPath(groupId), {
        method: "POST",
        body,
        schema: transactionSchema,
      }),
    onSuccess: (transaction) => {
      onCreated?.();
      return applyChange(client, groupId, transaction.id, transaction);
    },
    onError: (error) => {
      if (isNotFound(error)) checkGroup(client);
    },
    onSettled: () => reloadRanges(client, groupId),
  });
}

export function useUpdateTransaction(groupId: string, transactionId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: TransactionDraft & { version: number }) =>
      requestJson(transactionPath(groupId, transactionId), {
        method: "PUT",
        body,
        schema: transactionSchema,
      }),
    onSuccess: (transaction) =>
      applyChange(client, groupId, transactionId, transaction),
    onError: async (error) => {
      if (isNotFound(error)) await markDeleted(client, groupId, transactionId);
    },
    onSettled: () => reloadRanges(client, groupId),
  });
}

export function useDeleteTransaction(groupId: string, transactionId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () =>
      requestJson(transactionPath(groupId, transactionId), {
        method: "DELETE",
        schema: z.undefined(),
      }),
    onSuccess: () => applyChange(client, groupId, transactionId, null),
    onError: async (error) => {
      if (isNotFound(error)) await markDeleted(client, groupId, transactionId);
    },
    onSettled: () => reloadRanges(client, groupId),
  });
}
