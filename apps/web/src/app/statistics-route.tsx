import { FIRST_DATE } from "@lifelog/contract";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { StatisticsScreen } from "../features/statistics/statistics-screen";
import { knownMember } from "../lib/member-owner";
import { useToday } from "../lib/use-today";
import { shownMonth } from "./calendar-search";
import { withGroup } from "./with-group";

const PATH = "/statistics";

/** 省略すると、家計簿で見ている月の年。 */
export type StatisticsSearch = { year?: number };

// 正しくない値はないものとして扱う。これからの年は、画面で今年にする。
export const validateStatisticsSearch = ({
  year,
}: Record<string, unknown>): StatisticsSearch => ({
  year:
    typeof year === "number" &&
    Number.isInteger(year) &&
    year >= Number(FIRST_DATE.slice(0, 4))
      ? year
      : undefined,
});

export const Statistics = withGroup(function Statistics({ group }) {
  const search = useSearch({ from: PATH });
  const navigate = useNavigate();
  const today = useToday();
  const year = search.year ?? Number(shownMonth(search, today).slice(0, 4));
  // 戻るボタンで切り替えをたどらないように、履歴は置き換える。
  const change = (changed: StatisticsSearch & { member?: string }) =>
    navigate({
      to: PATH,
      search: (current) => ({ ...current, ...changed }),
      replace: true,
    });
  return (
    <StatisticsScreen
      group={group}
      member={knownMember(group, search.member)}
      year={Math.min(year, Number(today.slice(0, 4)))}
      today={today}
      onMemberChange={(member) => change({ member })}
      onYearChange={(year) => change({ year })}
    />
  );
});
