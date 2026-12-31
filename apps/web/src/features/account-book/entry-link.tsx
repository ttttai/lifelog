import {
  type AccountBookEntry,
  toYearMonth,
  type YearMonth,
} from "@lifelog/contract";
import { Link, useLocation } from "@tanstack/react-router";
import type { ReactNode, Ref } from "react";
import { useToday } from "../../lib/use-today";

declare module "@tanstack/react-router" {
  interface HistoryState {
    /** 家計簿の行を押して積んだ履歴。1つ前は、家計簿になる。 */
    openedFromAccountBook?: true;
    /** 検索の結果を押して積んだ履歴。1つ前は、検索になる。 */
    openedFromSearch?: true;
  }
}

type LinkProps = {
  ref?: Ref<HTMLAnchorElement>;
  id: string;
  className: string;
  onClick?: () => void;
  children: ReactNode;
};

/** 編集を開いた画面を、履歴に残す。 */
function useOrigin() {
  const pathname = useLocation({ select: ({ pathname }) => pathname });
  switch (pathname) {
    case "/account-book":
      return { openedFromAccountBook: true as const };
    case "/search":
      return { openedFromSearch: true as const };
    default:
      return {};
  }
}

function TransactionLink({ id, ...props }: LinkProps) {
  return (
    <Link
      to="/transactions/$transactionId/edit"
      params={{ transactionId: id }}
      state={useOrigin()}
      {...props}
    />
  );
}

/** 固定費の編集は今月から始める。今月より後の月の内容から開くときは、その月から始める。 */
export function FixedCostLink({
  id,
  month,
  ...props
}: LinkProps & {
  /** 押すところに出している内容の月。 */
  month: YearMonth;
}) {
  const thisMonth = toYearMonth(useToday());
  return (
    <Link
      to="/fixed-costs/$fixedCostId/edit"
      params={{ fixedCostId: id }}
      search={month > thisMonth ? { from: month } : {}}
      state={useOrigin()}
      {...props}
    />
  );
}

/** 明細の編集に進む。 */
export function EntryLink({
  source: { type, id },
  date,
  ...props
}: {
  source: Pick<AccountBookEntry["source"], "type" | "id">;
} & Pick<AccountBookEntry, "date"> &
  Omit<LinkProps, "id">) {
  return type === "fixedCost" ? (
    <FixedCostLink id={id} month={toYearMonth(date)} {...props} />
  ) : (
    <TransactionLink id={id} {...props} />
  );
}
