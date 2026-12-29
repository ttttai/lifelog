import type { Group } from "@lifelog/contract";
import { DEFAULT_CATEGORIES, memberColor } from "@lifelog/domain";
import { AppError } from "../../../shared/application/app-error";
import {
  type MembershipLookup,
  verifyGroupAccess,
} from "../../../shared/application/group-access";
import { getGroup } from "./get-group";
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
