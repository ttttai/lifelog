import { type AssetsResponse, assetsResponseSchema } from "@lifelog/contract";
import { type QueryClient, queryOptions } from "@tanstack/react-query";
import { isNotFound, requestJson } from "../../lib/api-client";
import { checkGroup } from "../../lib/query-client";

const assetsKey = (groupId: string) => ["assets", groupId];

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

/** 読み込み済みの資産を、保存できた内容にそろえる。 */
export async function updateAssets(
  client: QueryClient,
  groupId: string,
  update: (current: AssetsResponse) => AssetsResponse,
) {
  const queryKey = assetsKey(groupId);
  // 保存する前に始まった読み込みに、古い内容で上書きされないようにする。
  await client.cancelQueries({ queryKey });
  client.setQueryData<AssetsResponse>(queryKey, (data) => data && update(data));
}

/** 失敗と伝わっても、サーバーでは済んでいることがあるので、いつも読み直す。 */
export const reloadAssets = (client: QueryClient, groupId: string) =>
  void client.invalidateQueries({ queryKey: assetsKey(groupId) });
