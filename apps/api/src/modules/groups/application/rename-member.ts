import type { Group } from "@lifelog/contract";
import type { GroupAccess } from "../../../shared/application/group-access";
import { getGroup } from "./get-group";
import type { GroupRepository } from "./group-repository";

// 変える対象は所属の確認で決まった本人だけ。
export async function renameMember(
  deps: { groups: GroupRepository },
  access: GroupAccess,
  displayName: string,
): Promise<Group> {
  await deps.groups.renameMember(access, displayName);
  return getGroup(deps, access);
}
