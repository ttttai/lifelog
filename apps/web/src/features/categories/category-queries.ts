import {
  type CategoriesResponse,
  type Category,
  type CategoryKind,
  categoriesResponseSchema,
} from "@lifelog/contract";
import { type QueryClient, queryOptions } from "@tanstack/react-query";
import { isNotFound, requestJson } from "../../lib/api-client";
import { checkGroup } from "../../lib/query-client";

export const categoriesPath = (groupId: string) =>
  `/api/groups/${groupId}/categories`;

const categoriesKey = (groupId: string, kind: CategoryKind) => [
  "categories",
  groupId,
  kind,
];

/** 並び順のすべて。非表示のものも含む。 */
export const categoriesQuery = (groupId: string, kind: CategoryKind) =>
  queryOptions({
    queryKey: categoriesKey(groupId, kind),
    // 既定では、失敗してデータがないと読み直さない。画面は失敗しても残るので、いつも読み直す。
    refetchOnWindowFocus: true,
    // networkModeがalwaysだと、既定では通信が戻っても読み直さない。
    refetchOnReconnect: true,
    queryFn: async ({ client }) => {
      try {
        return await requestJson(`${categoriesPath(groupId)}?kind=${kind}`, {
          schema: categoriesResponseSchema,
        });
      } catch (error) {
        if (isNotFound(error)) checkGroup(client);
        throw error;
      }
    },
  });

/** 読み込み済みの一覧を、保存できた内容にそろえる。 */
export async function updateCategories(
  client: QueryClient,
  groupId: string,
  kind: CategoryKind,
  update: (current: Category[]) => Category[],
) {
  const queryKey = categoriesKey(groupId, kind);
  // 保存する前に始まった読み込みに、古い内容で上書きされないようにする。
  await client.cancelQueries({ queryKey });
  client.setQueryData<CategoriesResponse>(
    queryKey,
    (data) => data && { categories: update(data.categories) },
  );
}

/** 失敗と伝わっても、サーバーでは済んでいることがあるので、いつも読み直す。 */
export const reloadCategories = (
  client: QueryClient,
  groupId: string,
  kind: CategoryKind,
) => void client.invalidateQueries({ queryKey: categoriesKey(groupId, kind) });
