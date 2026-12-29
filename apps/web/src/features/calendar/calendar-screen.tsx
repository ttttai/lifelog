import { toYearMonth, type YearMonth } from "@lifelog/contract";
import { useToday } from "../../lib/use-today";
import { MonthCalendar } from "./month-calendar";
import { MonthHeading } from "./month-heading";

// マスの中身は、4段階目以降で入れる。
const renderNothing = () => null;

// monthを省くと当月。
export function CalendarScreen({ month }: { month?: YearMonth }) {
  const today = useToday();
  const shownMonth = month ?? toYearMonth(today);

  // 画面の高さに収め、固定の高さの行を除いた残りをカレンダーにする。
  return (
    <main className="flex h-[calc(100dvh-var(--bottom-menu,0px))] flex-col overflow-hidden pt-[env(safe-area-inset-top)]">
      <header className="flex h-12 shrink-0 items-center px-4 md:h-16 md:px-6">
        <MonthHeading month={shownMonth} />
      </header>
      <MonthCalendar
        month={shownMonth}
        today={today}
        renderDay={renderNothing}
      />
    </main>
  );
}
