import { useMe } from "../features/auth/use-me";
import { OnboardingScreen } from "../features/groups/onboarding-screen";
import { CalendarPage } from "./calendar-page";
import { LogoutSection } from "./logout-section";

export function Home() {
  const me = useMe();

  // AuthGateの内側なので、ここではいつもデータがある。
  if (!me.data) return null;
  if (!me.data.group) {
    return (
      <OnboardingScreen>
        <LogoutSection />
      </OnboardingScreen>
    );
  }

  return <CalendarPage group={me.data.group} />;
}
