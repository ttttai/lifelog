import { AppError } from "./app-error";

// クラスは書き出さず型だけを公開するので、作れるのはこのファイルだけ。
class VerifiedGroupAccess {
  // #のある型は、オブジェクトを写しても引き継がれない。
  // biome-ignore lint/correctness/noUnusedPrivateClassMembers: 型を区別するためだけに持つ
  readonly #verified = true;

  constructor(
    readonly groupId: string,
    readonly memberId: string,
    readonly userId: string,
  ) {
    Object.freeze(this);
  }
}

export type GroupAccess = VerifiedGroupAccess;

export interface MembershipLookup {
  findMembership(
    userId: string,
    groupId: string,
  ): Promise<{ memberId: string } | undefined>;
  findGroupId(userId: string): Promise<string | undefined>;
  // 最初に参加した人。グループがなければundefined。
  findFirstUserId(groupId: string): Promise<string | undefined>;
}

export async function verifyGroupAccess(
  deps: { memberships: MembershipLookup },
  { userId, groupId }: { userId: string; groupId: string },
): Promise<GroupAccess> {
  const membership = await deps.memberships.findMembership(userId, groupId);
  // 存在しないグループと区別できないようにする。
  if (!membership) throw new AppError("not_found");
  return new VerifiedGroupAccess(groupId, membership.memberId, userId);
}
