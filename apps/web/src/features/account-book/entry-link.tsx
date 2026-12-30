import {
  type AccountBookEntry,
  toYearMonth,
  type YearMonth,
} from "@lifelog/contract";
import { Link, useLocation } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useToday } from "../../lib/use-today";

declare module "@tanstack/react-router" {
  interface HistoryState {
    /** 家計簿の行を押して積んだ履歴。1つ前は、家計簿になる。 */
    openedFromAccountBook?: true;
  }
}

type LinkProps = { id: string; className: string; children: ReactNode };

/** 編集を開いた画面を、履歴に残す。 */
function useOrigin() {
  const isAccountBook = useLocation({
    select: ({ pathname }) => pathname === "/account-book",
  });
  return isAccountBook ? { openedFromAccountBook: true as const } : {};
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
}: Pick<AccountBookEntry, "source" | "date"> & Omit<LinkProps, "id">) {
  return type === "fixedCost" ? (
    <FixedCostLink id={id} month={toYearMonth(date)} {...props} />
  ) : (
    <TransactionLink id={id} {...props} />
  );
}
