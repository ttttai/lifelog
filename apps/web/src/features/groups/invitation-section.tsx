import type { CreateInvitationResponse } from "@lifelog/contract";
import { useState } from "react";
import { Button } from "../../components/ui/button";
import { InviteLink, invitationUrl } from "./invite-link";
import {
  createInvitationErrorMessage,
  useCreateInvitation,
} from "./use-create-invitation";

const expiryFormat = new Intl.DateTimeFormat("ja-JP", {
  timeZone: "Asia/Tokyo",
  month: "numeric",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

// 日本時間の「1月5日 20:15」の形にする。
function formatExpiry(expiresAt: string) {
  const parts = new Map(
    expiryFormat
      .formatToParts(new Date(expiresAt))
      .map(({ type, value }) => [type, value]),
  );
  return `${parts.get("month")}月${parts.get("day")}日 ${parts.get("hour")}:${parts.get("minute")}`;
}

export function InvitationSection({ groupId }: { groupId: string }) {
  const create = useCreateInvitation();
  // 作り直しに失敗しても消えないように、最後に作れたリンクを別に持つ。
  const [link, setLink] = useState<CreateInvitationResponse>();

  return (
    <div className="mt-4">
      {link && (
        <div className="mb-3">
          <InviteLink url={invitationUrl(link.token)} />
          <p className="mt-2 text-xs text-sub">
            {formatExpiry(link.expiresAt)}まで
          </p>
        </div>
      )}
      {/* disabledにするとフォーカスが外れる。二重の送信はonClickで防ぐ。 */}
      <Button
        variant={link ? "outline" : "default"}
        aria-disabled={create.isPending || undefined}
        onClick={() => {
          if (!create.isPending) {
            create.mutate(groupId, { onSuccess: setLink });
          }
        }}
      >
        {link ? "作り直す" : "招待リンクを作る"}
      </Button>
      <p className="mt-2 text-xs text-sub">
        新しく作ると、前に作ったリンクは使えなくなります。
      </p>
      {create.isError && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {link
            ? "作り直せませんでした。前のリンクは使えなくなっている可能性があります。もう一度お試しください"
            : createInvitationErrorMessage(create.error)}
        </p>
      )}
    </div>
  );
}
