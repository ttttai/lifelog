import {
  addMonths,
  type Group,
  type LocalDate,
  parseYearMonth,
  type YearMonth,
} from "@lifelog/contract";
import type { ReactNode } from "react";
import { MemberSwitch } from "../../components/member-switch";
import { MonthHeading } from "../../components/month-heading";
import { MonthSummary, type MonthTotals } from "../../components/month-summary";
import {
  type ChangeMonth,
  useMonthNavigation,
} from "../../lib/use-month-navigation";
import type { CalendarItem } from "./calendar-item";
import { type DayTotals, MonthCalendar } from "./month-calendar";
import { MonthSlider } from "./month-slider";
import { type CalendarView, ViewSwitch } from "./view-switch";

type Props = {
  month: YearMonth;
  today: LocalDate;
  /** 省略すると全体。 */
  member?: string;
  /** 省略すると予定。 */
  view?: CalendarView;
  group: Pick<Group, "members" | "myMemberId">;
  items: CalendarItem[];
  /** 表示中の月の予定の件数。読み終わるまで省略する。 */
  events?: number;
  /** 表示中の月が締切の、未完了のTodoの件数。読み終わるまで省略する。 */
  openTodos?: number;
  /** 家計簿で出す、日ごとの支出と収入。読み終わるまで省略する。 */
  dayTotals?: DayTotals;
  /** 表示中の月の合計。読み終わるまで省略する。 */
  monthTotals?: MonthTotals;
  /** カレンダーの上に重ねて出す知らせ。 */
  notice?: ReactNode;
  /** 横に動かしている間に見える、前後の月の表を作る。 */
  renderNeighbor?: (month: YearMonth) => ReactNode;
  onMonthChange: ChangeMonth;
  onDayPress: (date: LocalDate) => void;
  onMemberChange: (member: string | undefined) => void;
  onViewChange: (view: CalendarView | undefined) => void;
};

export function CalendarScreen({
  month,
  today,
  member,
  view,
  group,
  items,
  events,
  openTodos,
  dayTotals,
  monthTotals,
  notice,
  renderNeighbor,
  onMonthChange,
  onDayPress,
  onMemberChange,
  onViewChange,
}: Props) {
  const navigation = useMonthNavigation(month, today, onMonthChange);
  // 表示できない月は、作らない。
  const neighbor = (count: number) => {
    const shown = parseYearMonth(addMonths(month, count));
    return shown && renderNeighbor?.(shown);
  };

  // 画面の高さに収め、固定の高さの行を除いた残りをカレンダーにする。
  return (
    <main
      // 1画面に収まっていても、iOSは画面全体を上下に引っ張れるので止める（index.css）。
      data-fixed-screen
      className="flex h-[calc(100dvh-var(--bottom-menu,0px))] flex-col overflow-hidden pt-[env(safe-area-inset-top)]"
    >
      {/* 切り替えは、横に並ぶ幅があるときだけ見出しの行に置く。 */}
      <header className="flex shrink-0 flex-col lg:h-16 lg:flex-row lg:items-center lg:pr-6">
        <div className="flex h-12 shrink-0 items-center pr-4 pl-1 md:h-16 md:pr-6 md:pl-3 lg:pr-0">
          <MonthHeading
            month={month}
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
      {view === "account-book" ? (
        <MonthSummary view="account-book" totals={monthTotals} />
      ) : (
        <MonthSummary view="schedule" events={events} openTodos={openTodos} />
      )}
      <MonthSlider
        month={month}
        previous={neighbor(-1)}
        next={neighbor(1)}
        onMove={(direction) =>
          (direction === "next" ? navigation.goNext : navigation.goPrevious)?.()
        }
        overlay={notice}
      >
        <MonthCalendar
          month={month}
          today={today}
          items={items}
          dayTotals={view === "account-book" ? dayTotals : undefined}
          onMonthChange={navigation.goTo}
          onDayPress={onDayPress}
        />
      </MonthSlider>
    </main>
  );
}
