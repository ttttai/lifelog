import type { Group } from "@lifelog/contract";
import { DEFAULT_CATEGORIES, memberColor } from "@lifelog/domain";
import { AppError } from "../../../shared/application/app-error";
import {
  type GroupAccess,
  type MembershipLookup,
  verifyGroupAccess,
} from "../../../shared/application/group-access";
import type { GroupRepository } from "./group-repository";

export async function createGroup(
  deps: { memberships: MembershipLookup; groups: GroupRepository },
  input: { userId: string; name: string; displayName: string },
): Promise<Group> {
  const created = await deps.groups.create({
    ...input,
    color: memberColor(0),
    categories: DEFAULT_CATEGORIES,
  });
  if (!created) throw new AppError("already_in_group");
  const access = await verifyGroupAccess(deps, {
    userId: input.userId,
    groupId: created.groupId,
  });
  return getGroup(deps, access);
}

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

export async function renameGroup(
  deps: { groups: GroupRepository },
  access: GroupAccess,
  name: string,
): Promise<Group> {
  await deps.groups.rename(access, name);
  return getGroup(deps, access);
}

// 変える対象は所属の確認で決まった本人だけ。
export async function renameMember(
  deps: { groups: GroupRepository },
  access: GroupAccess,
  displayName: string,
): Promise<Group> {
  await deps.groups.renameMember(access, displayName);
  return getGroup(deps, access);
}
