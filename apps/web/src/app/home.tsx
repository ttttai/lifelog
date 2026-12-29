import { Screen } from "../components/screen";
import { Button } from "../components/ui/button";
import { useLogout } from "../features/auth/use-logout";
import { useMe } from "../features/auth/use-me";

export function Home() {
  const me = useMe();
  const logout = useLogout();

  return (
    <Screen>
      <h1 className="text-2xl font-bold">LifeLog</h1>
      <p className="mt-2 mb-8 text-sm break-all text-sub">
        {me.data?.user.email}
      </p>
      <Button
        variant="outline"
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
    </Screen>
  );
}
