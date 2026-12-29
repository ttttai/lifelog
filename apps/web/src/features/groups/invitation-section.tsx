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

  return (
    <div className="mt-4">
      {create.data && (
        <div className="mb-3">
          <InviteLink url={invitationUrl(create.data.token)} />
          <p className="mt-2 text-xs text-sub">
            {formatExpiry(create.data.expiresAt)}まで
          </p>
        </div>
      )}
      {/* disabledにするとフォーカスが外れる。二重の送信はonClickで防ぐ。 */}
      <Button
        variant={create.data ? "outline" : "default"}
        aria-disabled={create.isPending || undefined}
        onClick={() => {
          if (!create.isPending) create.mutate(groupId);
        }}
      >
        {create.data ? "作り直す" : "招待リンクを作る"}
      </Button>
      {create.data && (
        <p className="mt-2 text-xs text-sub">
          作り直すと、前のリンクは使えなくなります。
        </p>
      )}
      {create.isError && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {createInvitationErrorMessage(create.error)}
        </p>
      )}
    </div>
  );
}
