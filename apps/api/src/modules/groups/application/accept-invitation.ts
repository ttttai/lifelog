import type { Group } from "@lifelog/contract";
import { memberColor } from "@lifelog/domain";
import { AppError } from "../../../shared/application/app-error";
import type { Clock } from "../../../shared/application/clock";
import type { MembershipLookup } from "../../../shared/application/group-access";
import { findJoinableInvitation } from "./find-joinable-invitation";
import { findMyGroup } from "./get-group";
import type { GroupRepository } from "./group-repository";
import type {
  InvitationRepository,
  InvitationTokens,
} from "./invitation-repository";

export async function acceptInvitation(
  deps: {
    memberships: MembershipLookup;
    groups: GroupRepository;
    invitations: InvitationRepository;
    invitationTokens: InvitationTokens;
    clock: Clock;
  },
  {
    userId,
    token,
    displayName,
  }: { userId: string; token: string; displayName: string },
): Promise<Group> {
  const tokenHash = await deps.invitationTokens.hash(token);
  if (!tokenHash) throw new AppError("invitation_not_found");
  const now = deps.clock.now();
  const joined = await deps.invitations.join({
    tokenHash,
    userId,
    displayName,
    // 参加するのはいつも2人目。
    color: memberColor(1),
    now,
  });
  // 先に調べると同時の参加をすり抜けるので、入れられなかった後で理由を調べる。
  if (!joined) {
    await findJoinableInvitation(deps, { userId, tokenHash, now });
    throw new Error("招待に参加できない理由がわかりません");
  }
  const group = await findMyGroup(deps, userId);
  if (!group) throw new Error("参加したグループが読めません");
  return group;
}
