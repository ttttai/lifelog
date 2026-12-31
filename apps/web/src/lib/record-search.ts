import type { LocalDate } from "@lifelog/contract";

/** 予定と家計簿の検索に渡す条件。省略したものでは絞らない。 */
export type RecordSearch = {
  text: string;
  from?: LocalDate;
  to?: LocalDate;
  categoryIds?: string[];
};

/** 検索のAPIのクエリ。 */
export const recordSearchParams = ({
  text,
  from,
  to,
  categoryIds = [],
}: RecordSearch) =>
  new URLSearchParams([
    ["q", text],
    ...(from ? [["from", from]] : []),
    ...(to ? [["to", to]] : []),
    ...categoryIds.map((id) => ["category", id]),
  ]).toString();
