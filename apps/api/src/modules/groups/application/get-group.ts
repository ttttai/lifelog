import type { Group } from "@lifelog/contract";
import { AppError } from "../../../shared/application/app-error";
import {
  type GroupAccess,
  type MembershipLookup,
  verifyGroupAccess,
} from "../../../shared/application/group-access";
import type { GroupRepository } from "./group-repository";

export async function getGroup(
  deps: { groups: GroupRepository },
  access: GroupAccess,
): Promise<Group> {
  const group = await deps.groups.find(access);
  if (!group) throw new AppError("not_found");
  return { ...group, myMemberId: access.memberId };
}

export async function findMyGroup(
  deps: { memberships: MembershipLookup; groups: GroupRepository },
  userId: string,
): Promise<Group | null> {
  const groupId = await deps.memberships.findGroupId(userId);
  if (groupId === undefined) return null;
  const access = await verifyGroupAccess(deps, { userId, groupId });
  return getGroup(deps, access);
}
