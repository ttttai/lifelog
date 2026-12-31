import type { LineReportKind } from "@lifelog/contract";
import { useRef, useState } from "react";
import { Button } from "../../components/ui/button";
import { ConfirmDialog } from "../../components/ui/confirm-dialog";
import { useDisconnectLine, useSendLineReport } from "./use-line";

const REPORTS: { kind: LineReportKind; label: string }[] = [
  { kind: "weekly", label: "毎週のカードを送る" },
  { kind: "daily", label: "毎朝のカードを送る" },
];

export function ConnectedLine({ groupId }: { groupId: string }) {
  const send = useSendLineReport(groupId);
  return (
    <>
      <p className="mt-6 text-sm font-bold">LINEのグループとつながっています</p>
      <h2 className="mt-6 text-xs font-bold text-sub">試しに送る</h2>
      <p className="mt-2 text-xs text-sub">
        今の記録で作ったカードが、すぐにLINEのグループに届きます。
      </p>
      <div className="mt-3 grid gap-3">
        {REPORTS.map(({ kind, label }) => (
          <Button
            key={kind}
            variant="outline"
            // disabledにするとフォーカスが外れる。二重の送信はonClickで防ぐ。
            aria-disabled={send.isPending || undefined}
            onClick={() => {
              if (!send.isPending) send.mutate(kind);
            }}
          >
            {label}
          </Button>
        ))}
      </div>
      {/* 後から足した枠は読み上げられないことがあるので、置いたままにする。 */}
      <p role="status" className="mt-2 text-center text-xs text-sub">
        {send.isSuccess &&
          (send.data.sent
            ? "送りました"
            : "今日の予定も締切のTodoもないので、送りませんでした")}
      </p>
      {send.isError && (
        <p role="alert" className="mt-2 text-sm text-danger">
          LINEに送れませんでした。もう一度お試しください
        </p>
      )}
      <Disconnect groupId={groupId} />
    </>
  );
}

function Disconnect({ groupId }: { groupId: string }) {
  const [confirming, setConfirming] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const disconnect = useDisconnectLine(groupId);
  return (
    <div className="mt-8 text-center">
      <Button ref={button} variant="text" onClick={() => setConfirming(true)}>
        つなぐのをやめる
      </Button>
      {confirming && (
        <ConfirmDialog
          title="つなぐのをやめますか？"
          description="毎週と毎朝の通知が、二人とも届かなくなります。"
          cancelLabel="キャンセル"
          actionLabel="やめる"
          danger
          pending={disconnect.isPending || disconnect.isSuccess}
          error={
            disconnect.isError
              ? "やめられませんでした。もう一度お試しください"
              : undefined
          }
          onCancel={() => setConfirming(false)}
          onAction={() => disconnect.mutate()}
          onReturnFocus={() => button.current?.focus()}
        />
      )}
    </div>
  );
}
