import { useSearch } from "@tanstack/react-router";
import { useMe } from "../features/auth/use-me";
import { CalendarScreen } from "../features/calendar/calendar-screen";
import { OnboardingScreen } from "../features/groups/onboarding-screen";
import { LogoutSection } from "./logout-section";

export function Home() {
  const me = useMe();
  const { month } = useSearch({ from: "__root__" });

  // AuthGateの内側なので、ここではいつもデータがある。
  if (!me.data) return null;
  if (!me.data.group) {
    return (
      <OnboardingScreen>
        <LogoutSection />
      </OnboardingScreen>
    );
  }

  return <CalendarScreen month={month} />;
}
