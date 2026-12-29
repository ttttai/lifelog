import { Button } from "../components/ui/button";
import { useLogout } from "../features/auth/use-logout";

export function LogoutSection() {
  const logout = useLogout();
  return (
    <>
      {/* disabledにするとフォーカスが外れる。二重の送信はonClickで防ぐ。 */}
      <Button
        variant="text"
        aria-disabled={logout.isPending || undefined}
        onClick={() => {
          if (!logout.isPending) logout.mutate();
        }}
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
