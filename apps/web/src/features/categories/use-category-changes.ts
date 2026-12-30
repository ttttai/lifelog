import {
  type Category,
  type CategoryKind,
  categoriesResponseSchema,
  categorySchema,
} from "@lifelog/contract";
import {
  MutationObserver,
  type QueryClient,
  useMutationState,
  useQueryClient,
} from "@tanstack/react-query";
import { useState } from "react";
import { ApiError, isNotFound, requestJson } from "../../lib/api-client";
import { checkGroup } from "../../lib/query-client";
import { applyChange, type CategoryChange } from "./category-list";
import {
  categoriesPath,
  reloadCategories,
  updateCategories,
} from "./category-queries";
import { categoryScope } from "./use-category-mutations";

const pendingFilters = (groupId: string, kind: CategoryKind) => ({
  mutationKey: ["category-change", groupId, kind],
  status: "pending" as const,
});

/** 保存が終わっていない変更。した順に並ぶ。 */
const pendingChanges = (
  client: QueryClient,
  groupId: string,
  kind: CategoryKind,
) =>
  client
    .getMutationCache()
    .findAll(pendingFilters(groupId, kind))
    .map(({ state }) => state.variables as CategoryChange);

function save(
  client: QueryClient,
  groupId: string,
  kind: CategoryKind,
  change: CategoryChange,
) {
  const path = categoriesPath(groupId);
  const pending = () => pendingChanges(client, groupId, kind);
  const observer = new MutationObserver(client, {
    mutationKey: pendingFilters(groupId, kind).mutationKey,
    scope: categoryScope(groupId, kind),
    mutationFn: async (
      change: CategoryChange,
    ): Promise<(current: Category[]) => Category[]> => {
      if (change.type === "visibility") {
        const saved = await requestJson(
          `${path}/${encodeURIComponent(change.categoryId)}/visibility`,
          {
            method: "PUT",
            body: { hidden: change.hidden },
            schema: categorySchema,
          },
        );
        return (current) =>
          current.map((category) =>
            category.id === saved.id ? saved : category,
          );
      }
      // 続けて並び替えた途中の分は送らない。
      if (pending().findLast(({ type }) => type === "order") !== change) {
        return (current) => current;
      }
      const { categories } = await requestJson(`${path}/order`, {
        method: "PUT",
        body: { kind, categoryIds: change.categoryIds },
        schema: categoriesResponseSchema,
      });
      return () => categories;
    },
    onSuccess: (update) => updateCategories(client, groupId, kind, update),
    onError: (error) => {
      if (isNotFound(error)) checkGroup(client);
    },
    onSettled: () => {
      if (pending().at(-1) === change) reloadCategories(client, groupId, kind);
    },
  });
  // 外さないと、終わった後もキャッシュに残り続ける。
  return observer.mutate(change).finally(() => observer.reset());
}

function failureMessage(
  change: CategoryChange,
  categories: Category[],
  error: unknown,
) {
  if (change.type === "order") {
    return error instanceof ApiError && error.code === "version_conflict"
      ? "ほかの人が変更したので、読み直しました。もう一度並び替えてください"
      : "並び替えを保存できませんでした。もう一度お試しください";
  }
  const name = categories.find(({ id }) => id === change.categoryId)?.name;
  return `「${name}」を${change.hidden ? "非表示に" : "表示"}できませんでした。もう一度お試しください`;
}

/** 並び替えと、表示の切り替え。表示はすぐに変わり、保存できなければ元に戻る。 */
export function useCategoryChanges(
  groupId: string,
  kind: CategoryKind,
  saved: Category[] | undefined,
) {
  const client = useQueryClient();
  const [failure, setFailure] = useState<string>();
  // 保存が始まるか終わったら描き直す。
  useMutationState({ filters: pendingFilters(groupId, kind) });
  // useMutationStateの値は遅れて変わるので、操作した直後の描画でも合うように、今の分を読む。
  const categories =
    saved && pendingChanges(client, groupId, kind).reduce(applyChange, saved);

  return {
    /** 保存を待つ間は、変更した後の一覧。 */
    categories,
    /** 最後に保存できなかった理由。 */
    failure,
    /** 保存できなければ、onFailureを呼ぶ。 */
    change: async (next: CategoryChange, onFailure: () => void) => {
      setFailure(undefined);
      try {
        await save(client, groupId, kind, next);
      } catch (error) {
        const isReplaced =
          next.type === "order" &&
          pendingChanges(client, groupId, kind).some(
            ({ type }) => type === "order",
          );
        // 後に並び替えた分が待っていれば、その結果に任せる。
        if (isReplaced) return;
        setFailure(failureMessage(next, categories ?? [], error));
        onFailure();
      }
    },
  };
}
