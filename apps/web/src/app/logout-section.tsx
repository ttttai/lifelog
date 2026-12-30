import { Button } from "../components/ui/button";
import { useLogout } from "../features/auth/use-logout";

export function LogoutSection() {
  const logout = useLogout();
  return (
    <>
      <Button
        variant="text"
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
}
