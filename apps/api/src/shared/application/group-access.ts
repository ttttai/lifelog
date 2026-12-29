import { AppError } from "./app-error";

// 型の上だけの印。書き出さないので、ほかの場所ではGroupAccessを作れない。
declare const verified: unique symbol;

export type GroupAccess = {
  readonly groupId: string;
  readonly memberId: string;
  readonly userId: string;
  readonly [verified]: true;
};

export interface MembershipLookup {
  findMembership(
    userId: string,
    groupId: string,
  ): Promise<{ memberId: string } | undefined>;
  findGroupId(userId: string): Promise<string | undefined>;
}

export async function verifyGroupAccess(
  deps: { memberships: MembershipLookup },
  { userId, groupId }: { userId: string; groupId: string },
): Promise<GroupAccess> {
  const membership = await deps.memberships.findMembership(userId, groupId);
  // 存在しないグループと区別できないようにする。
  if (!membership) throw new AppError("not_found");
  return { userId, groupId, memberId: membership.memberId } as GroupAccess;
}
