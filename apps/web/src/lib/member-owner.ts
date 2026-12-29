import type { Group } from "@lifelog/contract";

/** 選んだメンバーの表示に出すか。全員のものは、どの表示にも出す。memberを省略すると全体。 */
export const isShownFor = (memberId: string | null, member?: string) =>
  !member || memberId === null || memberId === member;

/**
 * 誰のものか。参加したばかりの相手のものは、メンバーを読み直すまで
 * 名前がわからないので、undefinedになる。
 */
export const ownerName = (
  memberId: string | null,
  members: Group["members"],
): string | undefined =>
  memberId === null
    ? "全員"
    : members.find(({ id }) => id === memberId)?.displayName;
