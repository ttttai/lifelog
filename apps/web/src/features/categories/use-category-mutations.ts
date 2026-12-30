import {
  type CategoryDraft,
  type CategoryKind,
  categorySchema,
} from "@lifelog/contract";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { isNotFound, requestJson } from "../../lib/api-client";
import { checkGroup } from "../../lib/query-client";
import {
  categoriesPath,
  reloadCategories,
  updateCategories,
} from "./category-queries";

/**
 * 同じ一覧の変更は、前の答えを待ってから送る。並び替えの答えを待つ間に足したり
 * 直したりしても、追い越して断られたり、古い内容に戻ったりしない。
 */
export const categoryScope = (groupId: string, kind: CategoryKind) => ({
  id: `categories:${groupId}:${kind}`,
});

export function useCreateCategory(groupId: string, kind: CategoryKind) {
  const client = useQueryClient();
  return useMutation({
    scope: categoryScope(groupId, kind),
    mutationFn: (draft: CategoryDraft) =>
      requestJson(categoriesPath(groupId), {
        method: "POST",
        body: { ...draft, kind },
        schema: categorySchema,
      }),
    onSuccess: (created) =>
      updateCategories(client, groupId, kind, (current) => [
        ...current.filter(({ id }) => id !== created.id),
        created,
      ]),
    onError: (error) => {
      if (isNotFound(error)) checkGroup(client);
    },
    onSettled: () => reloadCategories(client, groupId, kind),
  });
}

/** onChangeは、名前や色を出しているものを読み直すために、変わったかもしれないときに呼ぶ。 */
export function useUpdateCategory(
  groupId: string,
  kind: CategoryKind,
  categoryId: string,
  onChange: () => void,
) {
  const client = useQueryClient();
  return useMutation({
    scope: categoryScope(groupId, kind),
    mutationFn: (draft: CategoryDraft) =>
      requestJson(
        `${categoriesPath(groupId)}/${encodeURIComponent(categoryId)}`,
        { method: "PUT", body: draft, schema: categorySchema },
      ),
    onSuccess: (updated) =>
      updateCategories(client, groupId, kind, (current) =>
        current.map((category) =>
          category.id === categoryId ? updated : category,
        ),
      ),
    onError: (error) => {
      if (isNotFound(error)) checkGroup(client);
    },
    onSettled: () => {
      reloadCategories(client, groupId, kind);
      onChange();
    },
  });
}
