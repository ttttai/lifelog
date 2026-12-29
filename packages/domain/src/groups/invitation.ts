import { MAX_GROUP_MEMBERS } from "./member-color";

export const INVITATION_TTL_DAYS = 7;
export const INVITATION_TTL_MS = INVITATION_TTL_DAYS * 24 * 60 * 60 * 1000;

export type InvitationState = {
  expiresAt: Date;
  usedAt: Date | null;
  revokedAt: Date | null;
};

export function invitationStatus(
  invitation: InvitationState,
  now: Date,
): "valid" | "used" | "revoked" | "expired" {
  if (invitation.usedAt) return "used";
  if (invitation.revokedAt) return "revoked";
  return invitation.expiresAt.getTime() <= now.getTime() ? "expired" : "valid";
}

// 参加を断る理由。断らなければundefined。
export function invitationRefusal(
  invitation: InvitationState,
  {
    now,
    alreadyJoined,
    memberCount,
  }: { now: Date; alreadyJoined: boolean; memberCount: number },
) {
  const status = invitationStatus(invitation, now);
  if (status !== "valid") return status;
  if (alreadyJoined) return "already_in_group";
  if (memberCount >= MAX_GROUP_MEMBERS) return "group_full";
  return undefined;
}
