import type { CategoryKind, Group } from "@lifelog/contract";
import { useQueries } from "@tanstack/react-query";
import { Link, Navigate } from "@tanstack/react-router";
import { ItemDeleted, ItemLoading } from "../../components/item-placeholders";
import { hasFailed } from "../../lib/query-client";
import { categorySearch, KINDS } from "./category-kinds";
import { categoriesQuery } from "./category-queries";

type Props = { group: Group; kind: CategoryKind; categoryId: string };

/** URLの種類の一覧にないとき。ほかの種類にあれば、その種類のURLに移る。 */
export function MissingCategory({ group, kind, categoryId }: Props) {
  const queries = useQueries({
    queries: KINDS.filter((other) => other !== kind).map((other) =>
      categoriesQuery(group.id, other),
    ),
  });
  const found = queries
    .flatMap(({ data }) => data?.categories ?? [])
    .find(({ id }) => id === categoryId);

  if (found) {
    return (
      <Navigate
        to="/settings/categories/$categoryId"
        params={{ categoryId }}
        search={categorySearch(found.kind)}
        replace
      />
    );
  }
  const waiting = queries.filter(({ data }) => !data);
  if (waiting.length > 0) {
    return (
      <ItemLoading
        failureMessage="カテゴリを読み込めませんでした"
        failed={waiting.some(hasFailed)}
        retrying={waiting.some(({ isFetching }) => isFetching)}
        onRetry={async () => {
          const results = await Promise.all(
            waiting.map(({ refetch }) => refetch()),
          );
          return { isError: results.some(({ isError }) => isError) };
        }}
      />
    );
  }
  return (
    <ItemDeleted message="このカテゴリは見つかりません">
      <Link
        to="/settings/categories"
        search={categorySearch(kind)}
        replace
        className="text-link underline"
      >
        カテゴリの一覧へ戻る
      </Link>
    </ItemDeleted>
  );
}
