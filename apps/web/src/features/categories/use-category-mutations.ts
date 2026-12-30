import {
  type CategoryDraft,
  type CategoryKind,
  categorySchema,
  categoryUsageSchema,
  MOVE_TO_NONE,
} from "@lifelog/contract";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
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

const categoryPath = (groupId: string, categoryId: string) =>
  `${categoriesPath(groupId)}/${encodeURIComponent(categoryId)}`;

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
      requestJson(categoryPath(groupId, categoryId), {
        method: "PUT",
        body: draft,
        schema: categorySchema,
      }),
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

/** 使っている記録を数える。前に数えたものは使わず、削除のボタンを押すたびに確かめる。 */
export function useCheckCategoryUsage(groupId: string, categoryId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () =>
      requestJson(`${categoryPath(groupId, categoryId)}/usage`, {
        schema: categoryUsageSchema,
      }),
    onError: (error) => {
      if (isNotFound(error)) checkGroup(client);
    },
  });
}

/** onChangeは、記録を読み直すために、変わったかもしれないときに呼ぶ。 */
export function useDeleteCategory(
  groupId: string,
  kind: CategoryKind,
  categoryId: string,
  onChange: () => void,
) {
  const client = useQueryClient();
  return useMutation({
    scope: categoryScope(groupId, kind),
    /** 移す先の番号。nullは「なし」、undefinedは移す記録がないとき。 */
    mutationFn: (moveTo: string | null | undefined) => {
      const path = categoryPath(groupId, categoryId);
      const query =
        moveTo === undefined
          ? ""
          : `?${new URLSearchParams({ moveTo: moveTo ?? MOVE_TO_NONE })}`;
      return requestJson(path + query, {
        method: "DELETE",
        schema: z.undefined(),
      });
    },
    onSuccess: () =>
      updateCategories(client, groupId, kind, (current) =>
        current.filter(({ id }) => id !== categoryId),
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
