import type { Group } from "@lifelog/contract";
import type { GroupAccess } from "../../../shared/application/group-access";
import { getGroup } from "./get-group";
import type { GroupRepository } from "./group-repository";

export async function renameGroup(
  deps: { groups: GroupRepository },
  access: GroupAccess,
  name: string,
): Promise<Group> {
  await deps.groups.rename(access, name);
  return getGroup(deps, access);
}
