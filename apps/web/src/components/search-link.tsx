import { Link } from "@tanstack/react-router";
import { cn } from "../lib/cn";
import { monthButtonClass } from "./month-arrow";
import { SearchIcon } from "./search-icon";

declare module "@tanstack/react-router" {
  interface HistoryState {
    /** 検索を開いたばかりで、まだ何も探していない。入力欄に移る。 */
    startsSearch?: true;
  }
}

/** 検索を開くマーク。targetは、最初に選んでおく種類。省略するとすべて。 */
export function SearchLink({
  target,
  className,
}: {
  target?: "todo" | "account-book";
  className?: string;
}) {
  return (
    <Link
      to="/search"
      // 最近の検索が出るように、開く前の画面で選んだメンバーでは絞らない。
      search={{ target, member: undefined }}
      state={{ startsSearch: true }}
      aria-label="検索"
      className={cn(monthButtonClass, className)}
    >
      <SearchIcon />
    </Link>
  );
}
