import {
  type AccountBookEntry,
  amountFor,
  type Budget,
  type CategoryKind,
  type FixedCost,
  type Group,
  type LocalDate,
  totalsOf,
  type YearMonth,
} from "@lifelog/contract";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { LoadErrorNotice } from "../../components/load-error";
import { MemberSwitch } from "../../components/member-switch";
import { MonthHeading } from "../../components/month-heading";
import { MonthSummary } from "../../components/month-summary";
import { NoticeStack } from "../../components/saved-notice";
import { buttonVariants } from "../../components/ui/button";
import { SegmentedControl } from "../../components/ui/segmented-control";
import { cn } from "../../lib/cn";
import { focusHeading } from "../../lib/focus-heading";
import { ownerName } from "../../lib/member-owner";
import { retryWithFocus } from "../../lib/retry-with-focus";
import {
  type ChangeMonth,
  useMonthNavigation,
} from "../../lib/use-month-navigation";
import { expenseBreakdown } from "./breakdown";
import { BudgetView } from "./budget-view";
import { CategoryBreakdown } from "./category-breakdown";
import { CategoryFilter } from "./category-filter";
import { EntryListByDay, EntryListByKind } from "./entry-list";
import { FixedCostList } from "./fixed-cost-list";

/** 表示の種類。省略するとカテゴリ別。 */
export type AccountBookTab = "budget" | "entries" | "fixed-costs";

const TABS = [
  { value: "categories", label: "カテゴリ別" },
  { value: "budget", label: "予算" },
  { value: "entries", label: "明細" },
  { value: "fixed-costs", label: "固定費" },
] as const;

type Props = {
  month: YearMonth;
  today: LocalDate;
  group: Group;
  /** 省略すると全体。 */
  member?: string;
  tab?: AccountBookTab;
  /** 明細を絞り込むカテゴリ。省略するとすべて。 */
  category?: { id: string; name: string; kind: CategoryKind };
  /** 絞り込むカテゴリがまだわからない。 */
  findingCategory: boolean;
  /** その月の日付の明細だけ。読み終わるまで省略する。 */
  entries?: AccountBookEntry[];
  /** すべての固定費。読み終わるまで省略する。 */
  fixedCosts?: FixedCost[];
  /** すべての月の予算。読み終わるまで省略する。 */
  budgets?: Budget[];
  /** 記録がないときの追加で、最初に入れておく日。省略すると今日。 */
  addDay?: LocalDate;
  /** 読み込めなかったときに渡す。 */
  failure?: {
    retrying: boolean;
    onRetry: () => Promise<{ isError: boolean }>;
  };
  /** 集計欄の下に並べる、資産と統計のカード。 */
  cards: ReactNode;
  onMonthChange: ChangeMonth;
  onMemberChange: (member: string | undefined) => void;
  onTabChange: (tab: AccountBookTab | undefined) => void;
  onCategoryClear: () => void;
};

export function AccountBookScreen({
  month,
  today,
  group,
  member,
  tab,
  category,
  findingCategory,
  entries,
  fixedCosts,
  budgets,
  addDay,
  failure,
  cards,
  onMonthChange,
  onMemberChange,
  onTabChange,
  onCategoryClear,
}: Props) {
  const navigation = useMonthNavigation(month, today, onMonthChange);
  const { members } = group;
  const shown = category
    ? entries?.filter((entry) => entry.category.id === category.id)
    : entries;
  const isReady = shown !== undefined && !findingCategory;
  const breakdown = expenseBreakdown(shown ?? [], member);
  const hasEntries = shown?.some((entry) => amountFor(entry, member) > 0);
  const isEmpty = isReady && (tab ? !hasEntries : breakdown.length === 0);
  const EntryList = category ? EntryListByDay : EntryListByKind;
  const memberName = member && ownerName(member, members);
  // カテゴリ別には支出だけを出すので、収入だけがある月もある。
  const missing = hasEntries ? "支出" : "記録";
  const emptyMessage =
    category && memberName
      ? `この月に、${memberName}の「${category.name}」の記録はありません`
      : category
        ? `この月に「${category.name}」の記録はありません`
        : memberName
          ? `この月に、${memberName}の${missing}はありません`
          : `この月の${missing}はありません`;

  return (
    <main className="flex min-h-[calc(100dvh-var(--bottom-menu,0px))] flex-col pt-[env(safe-area-inset-top)]">
      {/* カレンダーと同じ位置に、見出し、切り替え、集計欄を置く。4つの切り替えは、
          見出しと並べる幅があるときだけ右に置き、なければ一番下に置く。 */}
      <header className="shrink-0 lg:grid lg:grid-cols-[1fr_252px] xl:grid-cols-[1fr_210px_308px] lg:items-center lg:gap-x-4">
        <div className="flex h-12 items-center pr-4 pl-1 md:h-16 md:pr-6 md:pl-3 lg:pr-0">
          <MonthHeading
            month={month}
            onPrevious={navigation.goPrevious}
            onNext={navigation.goNext}
            onToday={navigation.goToday}
            searchTarget="account-book"
          />
        </div>
        <div className="px-4 pt-1 md:px-6 lg:p-0 lg:pr-6 xl:pr-0">
          <MemberSwitch
            members={members}
            myMemberId={group.myMemberId}
            value={member}
            onChange={onMemberChange}
            className="h-9 md:h-[34px]"
          />
        </div>
        <div className="lg:col-span-full lg:row-start-2">
          <MonthSummary
            view="account-book"
            totals={entries && totalsOf(entries, member)}
          />
        </div>
        <div className="flex gap-2 px-4 pt-0.5 pb-2 md:px-6 lg:col-span-full lg:row-start-3">
          {cards}
        </div>
        <div className="px-4 pt-1 md:px-6 lg:col-span-full lg:row-start-4 xl:col-span-1 xl:col-start-3 xl:row-start-1 xl:pt-0 xl:pl-0">
          <SegmentedControl
            label="表示する内容"
            options={TABS}
            value={tab ?? "categories"}
            onChange={(value) =>
              onTabChange(value === "categories" ? undefined : value)
            }
          />
        </div>
      </header>
      <div
        className={cn(
          "flex flex-col pt-2 pb-24",
          tab ? "px-4 md:px-6" : "px-[18px] md:px-6",
        )}
      >
        {tab === "fixed-costs" ? (
          <FixedCostList
            costs={fixedCosts}
            month={month}
            members={members}
            member={member}
            failed={failure !== undefined}
          />
        ) : tab === "budget" ? (
          <BudgetView
            budgets={budgets}
            entries={entries}
            month={month}
            hasMember={member !== undefined}
            failed={failure !== undefined}
          />
        ) : (
          <>
            {category && (
              <CategoryFilter
                category={category}
                total={shown && totalsOf(shown, member)}
                onClear={onCategoryClear}
              />
            )}
            {isReady &&
              (tab === "entries" ? (
                <EntryList entries={shown} members={members} member={member} />
              ) : (
                <CategoryBreakdown items={breakdown} />
              ))}
            {/* 変わったことを読み上げるために、文がないときも置いておく。 */}
            <p
              role="status"
              className="pt-10 text-center text-sm text-sub empty:hidden"
            >
              {isReady ? isEmpty && emptyMessage : !failure && "読み込み中…"}
            </p>
            {isEmpty && !category && (
              <Link
                to="/transactions/new"
                search={{ kind: "expense" }}
                state={{ addDraft: { transactionDate: addDay } }}
                className={cn(
                  buttonVariants(),
                  "mt-5 w-auto self-center px-6 text-[15px]",
                )}
              >
                ＋ 支出を追加
              </Link>
            )}
          </>
        )}
      </div>
      {/* 高さを持たせずに、下のメニューのすぐ上に重ねる。 */}
      <div className="sticky bottom-(--bottom-menu,0px) z-10 mt-auto h-0">
        <NoticeStack className="absolute inset-x-3 bottom-[calc(12px+max(0px,env(safe-area-inset-bottom)-var(--bottom-menu,0px)))] mx-auto max-w-[380px]">
          {failure && (
            <LoadErrorNotice
              retrying={failure.retrying}
              onRetry={() => retryWithFocus(failure.onRetry, focusHeading)}
            />
          )}
        </NoticeStack>
      </div>
    </main>
  );
}
