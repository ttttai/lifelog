import type {
  CreateInvitationResponse,
  Group,
  PreviewInvitationResponse,
} from "@lifelog/contract";
import {
  INVITATION_TTL_MS,
  invitationRefusal,
  memberColor,
} from "@lifelog/domain";
import { AppError } from "../../../shared/application/app-error";
import type { Clock } from "../../../shared/application/clock";
import type {
  GroupAccess,
  MembershipLookup,
} from "../../../shared/application/group-access";
import type { GroupRepository } from "./group-repository";
import { findMyGroup } from "./groups";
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

const codes = {
  used: "invitation_used",
  revoked: "invitation_revoked",
  expired: "invitation_expired",
  already_in_group: "already_in_group",
  group_full: "group_full",
} as const;

// 参加できるリンクを返し、できなければ理由を投げる。確認と参加で同じ理由にする。
async function findJoinableInvitation(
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
