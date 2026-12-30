import type { CreateInvitationResponse } from "@lifelog/contract";
import { INVITATION_TTL_MS } from "@lifelog/domain";
import { AppError } from "../../../shared/application/app-error";
import type { Clock } from "../../../shared/application/clock";
import type { GroupAccess } from "../../../shared/application/group-access";
import type {
  InvitationRepository,
  InvitationTokens,
} from "./invitation-repository";

export async function createInvitation(
  deps: {
    invitations: InvitationRepository;
    invitationTokens: InvitationTokens;
    clock: Clock;
  },
  access: GroupAccess,
): Promise<CreateInvitationResponse> {
  const { token, tokenHash } = await deps.invitationTokens.issue();
  const now = deps.clock.now();
  const expiresAt = new Date(now.getTime() + INVITATION_TTL_MS);
  const created = await deps.invitations.replace(access, {
    tokenHash,
    expiresAt,
    now,
  });
  if (!created) throw new AppError("group_full");
  return { token, expiresAt: expiresAt.toISOString() };
}
