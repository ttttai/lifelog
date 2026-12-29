import {
  localLoginResponseSchema,
  localLoginUsersResponseSchema,
} from "@lifelog/contract";
import { useMutation, useQuery } from "@tanstack/react-query";
import { LoadError } from "../../components/load-error";
import { Loading } from "../../components/loading";
import { Screen } from "../../components/screen";
import { Button } from "../../components/ui/button";
import { ApiError, requestJson } from "../../lib/api-client";
import { useSession } from "../../lib/session";

export function LoginScreen() {
  const { renew } = useSession();
  const users = useQuery({
    queryKey: ["local-login-users"],
    queryFn: () =>
      requestJson("/api/local-login/users", {
        schema: localLoginUsersResponseSchema,
      }),
    retry: false,
  });
  const login = useMutation({
    mutationFn: (email: string) =>
      requestJson("/api/local-login", {
        method: "POST",
        body: { email },
        schema: localLoginResponseSchema,
      }),
    onSuccess: renew,
  });

  // 仮ログインが使えない場所では、一覧のAPIがない。
  const unavailable =
    users.error instanceof ApiError && users.error.status === 404;
  if (users.isPending) {
    return <Loading />;
  }
  if (!users.data && !unavailable) {
    return <LoadError onRetry={() => users.refetch()} />;
  }

  return (
    <Screen className="pt-[24vh] text-center">
      <h1 className="text-[34px] leading-tight font-bold">LifeLog</h1>
      <p className="mt-4 text-sm leading-relaxed text-sub">
        予定、Todo、家計簿を
        <br />
        1つのカレンダーに
      </p>
      <div className="mt-[72px] flex flex-col gap-3">
        {unavailable ? (
          <p>ログインが必要です</p>
        ) : (
          <>
            <p className="text-xs text-sub">開発用のログイン</p>
            {/* disabledにするとフォーカスが外れる。二重の送信はonClickで防ぐ。 */}
            {users.data?.users.map(({ email, label }) => (
              <Button
                key={email}
                variant="outline"
                className="flex-col"
                aria-disabled={login.isPending || undefined}
                onClick={() => {
                  if (!login.isPending) login.mutate(email);
                }}
              >
                <span>{label}</span>
                <span className="text-xs font-normal text-sub">{email}</span>
              </Button>
            ))}
          </>
        )}
        {login.isError && (
          <p role="alert" className="text-sm text-danger">
            ログインできませんでした。もう一度お試しください
          </p>
        )}
      </div>
    </Screen>
  );
}
