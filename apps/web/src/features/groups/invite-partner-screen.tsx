import { INVITATION_TTL_DAYS } from "@lifelog/contract";
import { Navigate, useNavigate } from "@tanstack/react-router";
import { Screen } from "../../components/screen";
import { Button } from "../../components/ui/button";
import { InviteLink, invitationUrl } from "./invite-link";
import { useInvitePartner } from "./invite-partner";
import { createInvitationErrorMessage } from "./use-create-invitation";

export function InvitePartnerScreen() {
  const { groupId, invitation } = useInvitePartner();
  const navigate = useNavigate();
  // 開き直すとリンクは残っていないので、カレンダーに移る。
  if (!groupId) return <Navigate to="/" replace />;

  return (
    <Screen className="pt-10 md:pt-24">
      <h1 className="text-[22px] font-bold">相手を招待</h1>
      <p className="mt-1 text-[13px] text-sub">
        このリンクを相手に送ってください
      </p>
      <div className="mt-8">
        {invitation.data ? (
          <InviteLink url={invitationUrl(invitation.data.token)} />
        ) : invitation.isError ? (
          <>
            <p role="alert" className="mb-3 text-sm text-danger">
              {createInvitationErrorMessage(invitation.error)}
            </p>
            <Button
              variant="outline"
              onClick={() => invitation.mutate(groupId)}
            >
              もう一度試す
            </Button>
          </>
        ) : (
          <p className="rounded-[10px] bg-surface px-3.5 py-[17px] text-sm text-sub">
            リンクを作っています…
          </p>
        )}
      </div>
      <p className="mt-4 text-[13px] leading-relaxed text-sub">
        使えるのは1回だけで、期限は{INVITATION_TTL_DAYS}日です。
        <br />
        あとで設定から送ることもできます。
      </p>
      <div className="mt-auto pt-8 md:mt-0">
        <Button
          variant="secondary"
          // 戻る操作で、この画面に戻らないように置き換える。
          onClick={() => navigate({ to: "/", replace: true })}
        >
          カレンダーへ進む
        </Button>
      </div>
    </Screen>
  );
}
