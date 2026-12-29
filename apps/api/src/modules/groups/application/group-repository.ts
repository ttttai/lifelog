import type { Group } from "@lifelog/contract";
import type { CategoryColor, CategoryKind, MemberColor } from "@lifelog/domain";
import type { GroupAccess } from "../../../shared/application/group-access";

export interface GroupRepository {
  // まだ所属がないのでGroupAccessを取らない。
  // すでにどこかに入っていれば、何も作らずにundefinedを返す。
  create(input: {
    userId: string;
    name: string;
    displayName: string;
    color: MemberColor;
    // 種類ごとに、この順で並べる。
    categories: { kind: CategoryKind; name: string; color: CategoryColor }[];
  }): Promise<{ groupId: string } | undefined>;
  find(access: GroupAccess): Promise<Omit<Group, "myMemberId"> | undefined>;
  renameMember(access: GroupAccess, displayName: string): Promise<void>;
  rename(access: GroupAccess, name: string): Promise<void>;
}
