import type { YearMonth } from "@lifelog/contract";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useMe } from "../features/auth/use-me";
import { CalendarScreen } from "../features/calendar/calendar-screen";
import type { CalendarView } from "../features/calendar/view-switch";
import { OnboardingScreen } from "../features/groups/onboarding-screen";
import { LogoutSection } from "./logout-section";

type Search = { month?: YearMonth; member?: string; view?: CalendarView };

export function Home() {
  const me = useMe();
  const { month, member, view } = useSearch({ from: "__root__" });
  const navigate = useNavigate();
  // 戻るボタンで切り替えをたどらないように、履歴は置き換える。
  const change = (changed: (current: Search) => Search) =>
    navigate({
      to: "/",
      search: (current) => ({ ...current, ...changed(current) }),
      replace: true,
    });

  // AuthGateの内側なので、ここではいつもデータがある。
  if (!me.data) return null;
  if (!me.data.group) {
    return (
      <OnboardingScreen>
        <LogoutSection />
      </OnboardingScreen>
    );
  }

  return (
    <CalendarScreen
      month={month}
      member={member}
      view={view}
      group={me.data.group}
      onMonthChange={(update) =>
        change((current) => ({ month: update(current.month) }))
      }
      onMemberChange={(member) => change(() => ({ member }))}
      onViewChange={(view) => change(() => ({ view }))}
    />
  );
}
