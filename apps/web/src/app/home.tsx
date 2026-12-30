import { Button } from "../components/ui/button";
import { useLogout } from "../features/auth/use-logout";
import { useMe } from "../features/auth/use-me";
import { GroupHome } from "../features/groups/group-home";
import { OnboardingScreen } from "../features/groups/onboarding-screen";

export function Home() {
  const me = useMe();
  const logout = useLogout();

  // AuthGateの内側なので、ここではいつもデータがある。
  if (!me.data) return null;
  const { group } = me.data;
  const logoutSection = (variant: "outline" | "text") => (
    <>
      <Button
        variant={variant}
        disabled={logout.isPending}
        onClick={() => logout.mutate()}
      >
        ログアウト
      </Button>
      {logout.isError && (
        <p role="alert" className="mt-3 text-sm text-danger">
          ログアウトできませんでした。もう一度お試しください
        </p>
      )}
    </>
  );
  if (!group) {
    return <OnboardingScreen>{logoutSection("text")}</OnboardingScreen>;
  }

  return <GroupHome group={group}>{logoutSection("outline")}</GroupHome>;
}
