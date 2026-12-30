import {
  FIRST_DATE,
  type Group,
  type LocalDate,
  type MonthTotal,
  sumTotals,
  totalsUntil,
  toYearMonth,
} from "@lifelog/contract";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ItemLoading } from "../../components/item-placeholders";
import { ReloadErrorNotice } from "../../components/load-error";
import { MemberSwitch } from "../../components/member-switch";
import { MonthArrow } from "../../components/month-arrow";
import { Screen } from "../../components/screen";
import { BackLink, SubHeader } from "../../components/sub-header";
import { cn } from "../../lib/cn";
import { hasFailed } from "../../lib/query-client";
import { formatSignedYen, formatYen } from "../../lib/yen";
import { BalanceChart } from "./balance-chart";
import { monthlyTotalsQuery } from "./monthly-totals-query";

const FIRST_YEAR = Number(FIRST_DATE.slice(0, 4));

type Props = {
  group: Group;
  /** 省略すると全体。 */
  member?: string;
  year: number;
  today: LocalDate;
  onMemberChange: (member: string | undefined) => void;
  onYearChange: (year: number) => void;
};

/** 家計簿の記録から数えた、月ごとの収支の1年分。 */
export function StatisticsScreen({
  group,
  member,
  year,
  today,
  onMemberChange,
  onYearChange,
}: Props) {
  const query = useQuery(monthlyTotalsQuery(group.id, year));
  const thisYear = Number(today.slice(0, 4));
  const totals =
    query.data && totalsUntil(query.data.months, toYearMonth(today), member);

  return (
    <Screen className="pt-1">
      <SubHeader title="統計" leading={<BackLink to="/account-book" />} />
      <div className="pt-1">
        <MemberSwitch
          members={group.members}
          myMemberId={group.myMemberId}
          value={member}
          onChange={onMemberChange}
        />
      </div>
      <div className="-ml-3 flex items-center pt-1">
        <MonthArrow
          direction="previous"
          label="前の年"
          onClick={year > FIRST_YEAR ? () => onYearChange(year - 1) : undefined}
        />
        <h2
          aria-live="polite"
          className="text-[22px] font-bold whitespace-nowrap tabular-nums"
        >
          {year}年
        </h2>
        <MonthArrow
          direction="next"
          label="次の年"
          onClick={year < thisYear ? () => onYearChange(year + 1) : undefined}
        />
      </div>
      {totals ? (
        <YearTotals totals={totals} />
      ) : (
        <ItemLoading
          failureMessage="統計を読み込めませんでした"
          failed={hasFailed(query)}
          retrying={query.isFetching}
          onRetry={() => query.refetch()}
        />
      )}
      <ReloadErrorNotice queries={[query]} className="mt-auto" />
    </Screen>
  );
}

function YearTotals({ totals }: { totals: MonthTotal[] }) {
  if (totals.every(({ expense, income }) => expense === 0 && income === 0)) {
    return (
      <p
        role="status"
        className="flex flex-1 items-center justify-center text-sm text-sub"
      >
        この年の記録はありません
      </p>
    );
  }
  const { expense, income, balance } = sumTotals(totals);
  return (
    <>
      <dl className="flex flex-wrap gap-x-2 gap-y-1 px-1 pt-1">
        {[
          {
            label: "収入",
            text: formatYen(income),
            className: "text-income",
          },
          {
            label: "支出",
            text: formatYen(expense),
            className: "text-expense",
          },
          { label: "収支", text: formatSignedYen(balance) },
        ].map(({ label, text, className }) => (
          <div key={label} className="flex-1">
            <dt className="text-[11px] text-sub">{label}</dt>
            <dd
              className={cn(
                "text-[min(15px,3.7vw)]/5 font-bold whitespace-nowrap tabular-nums",
                className,
              )}
            >
              {text}
            </dd>
          </div>
        ))}
      </dl>
      <BalanceChart totals={totals} />
      <MonthList totals={totals} />
    </>
  );
}

const rowClass =
  "grid grid-cols-[2.75rem_1fr_1fr_1.15fr] items-center gap-x-1 px-1 text-right tabular-nums";

/** 新しい月から並べる。押すと、その月の家計簿を開く。 */
function MonthList({ totals }: { totals: MonthTotal[] }) {
  return (
    <>
      <div aria-hidden="true" className={cn(rowClass, "text-[11px] text-sub")}>
        <span className="text-left">月</span>
        <span>収入</span>
        <span>支出</span>
        <span>収支</span>
      </div>
      <ul aria-label="月ごとの収支" className="divide-y divide-line">
        {totals.toReversed().map(({ month, expense, income, balance }) => (
          <li key={month}>
            <Link
              to="/account-book"
              // カテゴリを絞り込んだ家計簿から来ても、その月の全部を見せる。
              search={(current) => ({
                ...current,
                month,
                tab: undefined,
                category: undefined,
              })}
              className={cn(
                rowClass,
                "min-h-[46px] rounded-lg text-[min(13px,3.6vw)] focus-visible:outline-2 focus-visible:outline-link",
              )}
            >
              <span className="text-left text-sm font-medium">
                {Number(month.slice(5))}月
              </span>
              <Amount label="収入">{formatYen(income)}</Amount>
              <Amount label="支出">{formatYen(expense)}</Amount>
              <Amount label="収支" className="font-bold">
                {formatSignedYen(balance)}
              </Amount>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

function Amount({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: string;
}) {
  return (
    <span className={cn("min-w-0 wrap-anywhere", className)}>
      <span className="sr-only">{label} </span>
      {children}
    </span>
  );
}
