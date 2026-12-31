import { type Column, or, type SQL, sql } from "drizzle-orm";

/**
 * どれかの列に、言葉が入っているか。空の言葉なら、条件を付けない。
 * D1のLIKEには50バイトまでしか渡せず、%と_も特別な意味になるので、instrで探す。
 */
export const anyIncludes = (
  columns: Column[],
  text: string,
): SQL | undefined =>
  text === ""
    ? undefined
    : or(
        ...columns.map(
          (column) => sql`instr(lower(${column}), lower(${text})) > 0`,
        ),
      );

/**
 * 列の値が、idsのどれかか。空なら、条件を付けない。
 * D1の1つの文には100個までしか値を渡せないので、まとめて1つで渡す。
 */
export const isOneOf = (column: Column, ids: string[]): SQL | undefined =>
  ids.length === 0
    ? undefined
    : sql`${column} IN (SELECT value FROM json_each(${JSON.stringify(ids)}))`;
