import type { SearchTarget } from "../features/search/search-screen";

/** 検索の画面で探すものを決める、検索パラメータ。 */
export type SearchParams = {
  /** 探す言葉。省略すると、まだ探していない。 */
  q?: string;
  target?: SearchTarget;
};

// 正しくない値はないものとして扱う。
export const validateSearchParams = ({
  q,
  target,
}: Record<string, unknown>): SearchParams => ({
  q: typeof q === "string" && q.trim() !== "" ? q.trim() : undefined,
  target:
    target === "event" || target === "todo" || target === "account-book"
      ? target
      : undefined,
});
