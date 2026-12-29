import type { Group, YearMonth } from "@lifelog/contract";
import { cn } from "../../lib/cn";
import { useToday } from "../../lib/use-today";
import { MemberSwitch } from "./member-switch";
import { MonthCalendar } from "./month-calendar";
import { MonthHeading } from "./month-heading";
import { MonthSummary } from "./month-summary";
import { useSwipe } from "./swipe";
import { type ChangeMonth, useMonthNavigation } from "./use-month-navigation";
import { type CalendarView, ViewSwitch } from "./view-switch";

// マスの中身は、4段階目以降で入れる。
const renderNothing = () => null;

type Props = {
  /** 省略すると当月。 */
  month?: YearMonth;
  /** 省略すると全体。 */
  member?: string;
  /** 省略すると予定。 */
  view?: CalendarView;
  group: Pick<Group, "members" | "myMemberId">;
  onMonthChange: ChangeMonth;
  onMemberChange: (member: string | undefined) => void;
  onViewChange: (view: CalendarView | undefined) => void;
};

export function CalendarScreen({
  month,
  member,
  view,
  group,
  onMonthChange,
  onMemberChange,
  onViewChange,
}: Props) {
  const today = useToday();
  const navigation = useMonthNavigation(month, today, onMonthChange);
  const swipe = useSwipe((direction) =>
    (direction === "next" ? navigation.goNext : navigation.goPrevious)?.(),
  );

  // 画面の高さに収め、固定の高さの行を除いた残りをカレンダーにする。
  return (
    <main className="flex h-[calc(100dvh-var(--bottom-menu,0px))] flex-col overflow-hidden pt-[env(safe-area-inset-top)]">
      {/* 切り替えは、横に並ぶ幅があるときだけ見出しの行に置く。 */}
      <header className="flex shrink-0 flex-col lg:h-16 lg:flex-row lg:items-center lg:pr-6">
        <div className="flex h-12 shrink-0 items-center pr-4 pl-1 md:h-16 md:pr-6 md:pl-3 lg:pr-0">
          <MonthHeading
            month={navigation.month}
            onPrevious={navigation.goPrevious}
            onNext={navigation.goNext}
            onToday={navigation.goToday}
          />
        </div>
        <div className="flex flex-col gap-2 px-4 pt-1 md:px-6 lg:ml-auto lg:flex-row lg:gap-4 lg:p-0">
          <MemberSwitch
            members={group.members}
            myMemberId={group.myMemberId}
            value={member}
            onChange={onMemberChange}
            className="h-9 md:h-[34px] lg:w-[290px]"
          />
          <ViewSwitch
            value={view}
            onChange={onViewChange}
            className="lg:w-[214px]"
          />
        </div>
      </header>
      {/* 件数と金額は、4段階目以降で集計して渡す。 */}
      {view === "account-book" ? (
        <MonthSummary view="account-book" expense={0} income={0} />
      ) : (
        <MonthSummary view="schedule" events={0} openTodos={0} />
      )}
      {/* 縦のスクロールと拡大はブラウザに任せ、横の動きを月の移動に使う。 */}
      <div
        className={cn(
          "flex min-h-0 flex-1 flex-col",
          swipe.zoomed ? "touch-manipulation" : "touch-pan-y touch-pinch-zoom",
        )}
        {...swipe.handlers}
      >
        <MonthCalendar
          month={navigation.month}
          today={today}
          renderDay={renderNothing}
        />
      </div>
    </main>
  );
}
