import { useMe } from "../features/auth/use-me";
import { GroupHome } from "../features/groups/group-home";
import { OnboardingScreen } from "../features/groups/onboarding-screen";
import { LogoutSection } from "./logout-section";

export function Home() {
  const me = useMe();

  // AuthGateの内側なので、ここではいつもデータがある。
  if (!me.data) return null;
  const { group } = me.data;
  if (!group) {
    return (
      <OnboardingScreen>
        <LogoutSection />
      </OnboardingScreen>
    );
  }

  return <GroupHome group={group} />;
}
