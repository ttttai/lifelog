import type { ReactNode } from "react";
import { LoadError } from "../components/load-error";
import { Loading } from "../components/loading";
import { LoginScreen } from "../features/auth/login-screen";
import { useMe } from "../features/auth/use-me";
import { isUnauthenticated } from "../lib/query-client";

// URLを変えずに切り替えるので、ログインした後は開いていた画面が出る。
export function AuthGate({ children }: { children: ReactNode }) {
  const me = useMe();

  // 途中で切れたときは前のデータが残っているので、先に401を見る。
  if (isUnauthenticated(me.error)) {
    return <LoginScreen />;
  }
  // 読み直しに失敗しても、表示中の画面は消さない。
  if (me.data) {
    return children;
  }
  if (me.isPending) {
    return <Loading />;
  }
  return <LoadError onRetry={() => me.refetch()} />;
}
