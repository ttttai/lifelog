import type { PreviewInvitationResponse } from "@lifelog/contract";
import { AppError } from "../../../shared/application/app-error";
import type { Clock } from "../../../shared/application/clock";
import type { MembershipLookup } from "../../../shared/application/group-access";
import { findJoinableInvitation } from "./find-joinable-invitation";
import type {
  InvitationRepository,
  InvitationTokens,
} from "./invitation-repository";

export async function previewInvitation(
  deps: {
    memberships: MembershipLookup;
    invitations: InvitationRepository;
    invitationTokens: InvitationTokens;
    clock: Clock;
  },
  { userId, token }: { userId: string; token: string },
): Promise<PreviewInvitationResponse> {
  const tokenHash = await deps.invitationTokens.hash(token);
  if (!tokenHash) throw new AppError("invitation_not_found");
  const { groupId, groupName, inviterName } = await findJoinableInvitation(
    deps,
    {
      userId,
      tokenHash,
      now: deps.clock.now(),
    },
  );
  return { groupId, groupName, inviterName };
}
