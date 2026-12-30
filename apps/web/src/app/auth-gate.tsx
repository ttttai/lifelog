import { type ReactNode, useState } from "react";
import { LoadError } from "../components/load-error";
import { Loading } from "../components/loading";
import { LoginScreen } from "../features/auth/login-screen";
import { useMe } from "../features/auth/use-me";
import { focusHeading } from "../lib/focus-heading";
import { PausedContext } from "../lib/paused";
import { isUnauthenticated } from "../lib/query-client";
import { useSession } from "../lib/session";

/** ログインの画面から替わったときの、画面全体のref。押したボタンが消えるので、見出しに移る。 */
const focusFirstHeading = (screen: HTMLElement | null) => {
  if (screen) focusHeading();
};

// URLを変えずに切り替えるので、ログインした後は開いていた画面が出る。
export function AuthGate({ children }: { children: ReactNode }) {
  const me = useMe();
  const { isRenewed } = useSession();
  // 途中で切れたか。ログインした後の読み直しが通信などで失敗しても、同じ人だとわかるまでは
  // trueのままにする。
  const [expired, setExpired] = useState(false);
  const isLoggedOut = isUnauthenticated(me.error);
  if (!expired && isLoggedOut && me.data) setExpired(true);
  if (expired && me.isSuccess) setExpired(false);

  // 読み直しに失敗しても、表示中の画面は消さない。
  if (me.data) {
    return (
      <>
        <PausedContext value={expired}>
          {/* 切れても入力が消えないように、画面は外さずに、操作だけを止める。 */}
          <div ref={isRenewed ? focusFirstHeading : undefined} inert={expired}>
            {children}
          </div>
        </PausedContext>
        {expired && (
          <LoginScreen
            expired={{ onLogin: () => me.refetch({ throwOnError: true }) }}
          />
        )}
      </>
    );
  }
  if (isLoggedOut) {
    return <LoginScreen />;
  }
  if (me.isPending) {
    return <Loading />;
  }
  return <LoadError onRetry={() => me.refetch()} />;
}
