import { useMutation } from "@tanstack/react-query";
import { CONNECTION_FAILED } from "../../components/load-error";
import { Button, buttonVariants } from "../../components/ui/button";
import { ApiError } from "../../lib/api-client";
import { leavePage } from "../../lib/leave-page";
import { isUnauthenticated } from "../../lib/query-client";

/** ログインが済むと開くページ。ここを開くと、先にCloudflare Accessのログインが出る。 */
export const LOGIN_COMPLETE_PATH = "/login-complete";

/** 仮ログインのAPIの失敗から、公開した環境かを見分ける。APIがないか、期限が切れている。 */
export const isAccessLogin = (error: unknown) =>
  error instanceof ApiError && (error.status === 401 || error.status === 404);

/** 公開した環境のログイン。ログインの画面はCloudflare Accessが出す。 */
export function AccessLogin({
  expired,
}: {
  expired?: { onLogin: () => Promise<unknown> };
}) {
  const resume = useMutation({ mutationFn: async () => expired?.onLogin() });

  if (!expired) {
    return (
      // 読み込み直すと、画面より先にAccessのログインが出て、済むと同じURLに戻る。
      <Button onClick={() => leavePage.reload()}>ログイン</Button>
    );
  }
  return (
    <>
      {/* 名前を付けて、何度押しても同じタブを使う。noopenerを付けると、毎回新しいタブになる。 */}
      <a
        href={LOGIN_COMPLETE_PATH}
        target="lifelog-login"
        className={buttonVariants()}
      >
        新しいタブでログイン
      </a>
      {/* disabledにするとフォーカスが外れる。二重の送信はonClickで防ぐ。 */}
      <Button
        variant="outline"
        aria-disabled={resume.isPending || undefined}
        onClick={() => {
          if (!resume.isPending) resume.mutate();
        }}
      >
        続きから使う
      </Button>
      <Button variant="text" onClick={() => leavePage.reload()}>
        入力を捨ててログインし直す
      </Button>
      {resume.isError && (
        <p role="alert" className="text-sm text-danger">
          {isUnauthenticated(resume.error)
            ? "まだログインできていません。新しいタブでログインしてください"
            : CONNECTION_FAILED}
        </p>
      )}
    </>
  );
}
