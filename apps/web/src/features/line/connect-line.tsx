import { useState } from "react";
import { Button } from "../../components/ui/button";
import { useIssueLineCode, useLineStatus } from "./use-line";

const timeFormat = new Intl.DateTimeFormat("ja-JP", {
  timeZone: "Asia/Tokyo",
  hour: "numeric",
  minute: "2-digit",
});

export function ConnectLine({ groupId }: { groupId: string }) {
  const issue = useIssueLineCode(groupId);
  // つながると、この画面ごと消えて止まる。
  useLineStatus(groupId, { waitingUntil: issue.data?.expiresAt });
  return (
    <div className="mt-6">
      {issue.data && (
        <div className="mb-6">
          <p className="mb-3 text-sm">
            この合言葉を、LifeLogの公式アカウントがいるLINEのグループに送ってください。
          </p>
          <CodeToSend code={issue.data.code} />
          <p className="mt-2 text-xs text-sub">
            {timeFormat.format(new Date(issue.data.expiresAt))}まで
          </p>
        </div>
      )}
      {/* disabledにするとフォーカスが外れる。二重の送信はonClickで防ぐ。 */}
      <Button
        variant={issue.data ? "outline" : "default"}
        aria-disabled={issue.isPending || undefined}
        onClick={() => {
          if (!issue.isPending) issue.mutate();
        }}
      >
        {issue.data ? "合言葉を作り直す" : "つなぐ"}
      </Button>
      {issue.isError && (
        <p role="alert" className="mt-2 text-sm text-danger">
          合言葉を作れませんでした。もう一度お試しください
        </p>
      )}
      <p className="mt-3 text-xs text-sub">
        LINEのグループにいる全員に、家計と予定が届きます。
      </p>
    </div>
  );
}

function CodeToSend({ code }: { code: string }) {
  const [notice, setNotice] = useState("");

  // スマホでは、共有の画面からそのままLINEのグループに送れる。
  const share = async () => {
    setNotice("");
    if (navigator.share) {
      try {
        return await navigator.share({ text: code });
      } catch (error) {
        // 利用者がやめただけなら、何もしない。
        if ((error as Error).name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(code);
      setNotice("コピーしました");
    } catch {
      setNotice("コピーできませんでした。合言葉を選んでコピーしてください");
    }
  };

  return (
    <>
      <p className="rounded-[10px] bg-surface px-3.5 py-[17px] text-center font-medium wrap-anywhere select-all">
        {code}
      </p>
      <Button className="mt-4" onClick={share}>
        合言葉を送る
      </Button>
      {/* 後から足した枠は読み上げられないことがあるので、置いたままにする。 */}
      <p
        role="status"
        className={notice ? "mt-2 text-center text-xs text-sub" : undefined}
      >
        {notice}
      </p>
    </>
  );
}
