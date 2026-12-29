import {
  type FixedCost,
  type FixedCostChange,
  type FixedCostDraft,
  type FixedCostEnd,
  type FixedCostsResponse,
  fixedCostSchema,
  type NewRecord,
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
  fixedCostPath,
  fixedCostsKey,
  fixedCostsPath,
} from "./fixed-cost-queries";
import { accountBookKey } from "./transaction-queries";
import { useReloadAccountBook } from "./use-transaction-mutations";

/** 読み込み済みの一覧を、保存できた内容にそろえる。並び順は、読み直したときに直る。 */
async function updateFixedCosts(
  client: QueryClient,
  groupId: string,
  update: (current: FixedCost[]) => FixedCost[],
) {
  // 保存する前に始まった読み込みに、古い内容で上書きされないようにする。
  await client.cancelQueries({ queryKey: accountBookKey(groupId) });
  client.setQueryData<FixedCostsResponse>(
    fixedCostsKey(groupId),
    (data) => data && { fixedCosts: update(data.fixedCosts) },
  );
}

/** 1件の変更に共通の後始末。 */
function useFixedCostCache(groupId: string, fixedCostId: string) {
  const client = useQueryClient();
  const remove = () =>
    updateFixedCosts(client, groupId, (costs) =>
      costs.filter(({ id }) => id !== fixedCostId),
    );
  return {
    replace: (saved: FixedCost) =>
      updateFixedCosts(client, groupId, (costs) =>
        costs.map((cost) => (cost.id === saved.id ? saved : cost)),
      ),
    remove,
    // 相手が先に削除していたら、削除されたものとして扱う。
    onError: async (error: Error) => {
      if (!isNotFound(error)) return;
      await remove();
      checkGroup(client);
    },
    // 失敗と伝わっても、サーバーでは済んでいることがあるので、いつも読み直す。
    onSettled: useReloadAccountBook(groupId),
  };
}

export function useCreateFixedCost(groupId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: NewRecord<FixedCostDraft>) =>
      requestJson(fixedCostsPath(groupId), {
        method: "POST",
        body,
        schema: fixedCostSchema,
      }),
    onSuccess: (created) =>
      updateFixedCosts(client, groupId, (costs) => [
        // 応答が届かなかった保存のやり直しなら、読み直した一覧にもうある。
        ...costs.filter(({ id }) => id !== created.id),
        created,
      ]),
    onError: (error) => {
      if (isNotFound(error)) checkGroup(client);
    },
    onSettled: useReloadAccountBook(groupId),
  });
}

export function useChangeFixedCost(groupId: string, fixedCostId: string) {
  const { replace, onError, onSettled } = useFixedCostCache(
    groupId,
    fixedCostId,
  );
  return useMutation({
    mutationFn: (body: FixedCostChange & { version: number }) =>
      requestJson(fixedCostPath(groupId, fixedCostId), {
        method: "PUT",
        body,
        schema: fixedCostSchema,
      }),
    onSuccess: replace,
    onError,
    onSettled,
  });
}

/** 最後の月を決めるか、取り消す。 */
export function useEndFixedCost(groupId: string, fixedCostId: string) {
  const { replace, onError, onSettled } = useFixedCostCache(
    groupId,
    fixedCostId,
  );
  return useMutation({
    mutationFn: (body: FixedCostEnd & { version: number }) =>
      requestJson(`${fixedCostPath(groupId, fixedCostId)}/end`, {
        method: "PUT",
        body,
        schema: fixedCostSchema,
      }),
    onSuccess: replace,
    onError,
    onSettled,
  });
}

export function useDeleteFixedCost(groupId: string, fixedCostId: string) {
  const { remove, onError, onSettled } = useFixedCostCache(
    groupId,
    fixedCostId,
  );
  return useMutation({
    mutationFn: () =>
      requestJson(fixedCostPath(groupId, fixedCostId), {
        method: "DELETE",
        schema: z.undefined(),
      }),
    onSuccess: remove,
    onError,
    onSettled,
  });
}
