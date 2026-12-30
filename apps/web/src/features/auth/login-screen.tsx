import {
  localLoginResponseSchema,
  localLoginUsersResponseSchema,
} from "@lifelog/contract";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useRef } from "react";
import {
  CONNECTION_FAILED,
  LoadError,
  RETRYING,
  RetryButton,
} from "../../components/load-error";
import { Loading } from "../../components/loading";
import { Screen } from "../../components/screen";
import { Button } from "../../components/ui/button";
import { ApiError, requestJson } from "../../lib/api-client";
import { hasFailed } from "../../lib/query-client";
import { retryWithFocus } from "../../lib/retry-with-focus";
import { useSession } from "../../lib/session";
import { ignoreRepeatedTap } from "../../lib/use-repeated-tap";
import { ExpiredLogin } from "./expired-login";

const TITLE = "LifeLog";

type Props = {
  /** 使っている途中で切れたとき。開いている画面の上に重ねて出す。 */
  expired?: {
    /** ログインの後に、続きから使えるようにする。失敗したら、もう一度選べる。 */
    onLogin: () => Promise<unknown>;
  };
};

export function LoginScreen({ expired }: Props) {
  const { renew, acceptUser } = useSession();
  const heading = useRef<HTMLHeadingElement>(null);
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
    onSuccess: ({ user }) => {
      if (!expired) return renew();
      // 別の人なら、読み直しを待たずに作り直す。待つ間に、前の人の続きを送らないようにする。
      return acceptUser(user.id) ? expired.onLogin() : undefined;
    },
  });

  // 仮ログインが使えない場所では、一覧のAPIがない。
  const unavailable =
    users.error instanceof ApiError && users.error.status === 404;
  if (!expired && users.isPending) {
    return <Loading />;
  }
  if (!expired && !users.data && !unavailable) {
    return <LoadError onRetry={() => users.refetch()} />;
  }

  const choices = (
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
              onClick={(event) => {
                // ログインがすぐに済むと、ダブルタップの間に、下の画面が出てくる。
                if (expired) ignoreRepeatedTap(event);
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
  );

  if (expired) {
    return (
      <ExpiredLogin
        title={TITLE}
        headingRef={heading}
        message={
          // 狭い画面では、文の切れ目で折り返す。
          <>
            <span className="inline-block">ログインの期限が切れました。</span>
            <span className="inline-block">入力中の内容は残っています</span>
          </>
        }
      >
        {users.data || unavailable ? (
          choices
        ) : hasFailed(users) ? (
          <div className="mt-[72px] flex flex-col items-center gap-4">
            {/* 同じ文のままだと、もう一度失敗しても読み上げられない。 */}
            <p role="alert">
              {users.isFetching ? RETRYING : CONNECTION_FAILED}
            </p>
            <RetryButton
              retrying={users.isFetching}
              onRetry={() =>
                retryWithFocus(users.refetch, () => heading.current?.focus())
              }
            />
          </div>
        ) : (
          <p role="status" className="mt-[72px] text-sub">
            読み込み中…
          </p>
        )}
      </ExpiredLogin>
    );
  }
  return (
    <Screen className="pt-[24vh] text-center">
      <h1 className="text-[34px] leading-tight font-bold">{TITLE}</h1>
      <p className="mt-4 text-sm leading-relaxed text-sub">
        予定、Todo、家計簿を
        <br />
        1つのカレンダーに
      </p>
      {choices}
    </Screen>
  );
}
