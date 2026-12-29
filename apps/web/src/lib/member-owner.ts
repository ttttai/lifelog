import type { Group } from "@lifelog/contract";

/** 誰のものかを表す色。メンバーの色か、全員の色。 */
export type Tone = "first" | "second" | "everyone";

const tones: Record<Group["members"][number]["color"], Tone> = {
  blue: "first",
  rose: "second",
};

/** 選んだメンバーの表示に出すか。全員のものは、どの表示にも出す。memberを省略すると全体。 */
export const isShownFor = (memberId: string | null, member?: string) =>
  !member || memberId === null || memberId === member;

/**
 * 誰のものか。参加したばかりの相手のものは、メンバーを読み直すまで
 * 名前がわからないので省略し、全員の色にする。
 */
export function ownerOf(
  memberId: string | null,
  members: Group["members"],
): { tone: Tone; name?: string } {
  if (memberId === null) return { tone: "everyone", name: "全員" };
  const owner = members.find(({ id }) => id === memberId);
  return owner
    ? { tone: tones[owner.color], name: owner.displayName }
    : { tone: "everyone" };
}
