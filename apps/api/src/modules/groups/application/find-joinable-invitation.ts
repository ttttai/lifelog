import { invitationRefusal } from "@lifelog/domain";
import { AppError } from "../../../shared/application/app-error";
import type { MembershipLookup } from "../../../shared/application/group-access";
import type { InvitationRepository } from "./invitation-repository";

const codes = {
  used: "invitation_used",
  revoked: "invitation_revoked",
  expired: "invitation_expired",
  already_in_group: "already_in_group",
  group_full: "group_full",
} as const;

// 参加できるリンクを返し、できなければ理由を投げる。確認と参加で同じ理由にする。
export async function findJoinableInvitation(
  deps: {
    memberships: MembershipLookup;
    invitations: InvitationRepository;
  },
  { userId, tokenHash, now }: { userId: string; tokenHash: string; now: Date },
) {
  const invitation = await deps.invitations.find(tokenHash);
  if (!invitation) throw new AppError("invitation_not_found");
  const refusal = invitationRefusal(invitation, {
    now,
    alreadyJoined: (await deps.memberships.findGroupId(userId)) !== undefined,
    memberCount: invitation.memberCount,
  });
  if (refusal) throw new AppError(codes[refusal]);
  return invitation;
}
