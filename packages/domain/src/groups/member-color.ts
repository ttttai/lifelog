// 参加した順に割り当てる。緑は「全員」に使うので含めない。
export const MEMBER_COLORS = ["blue", "rose"] as const;

export type MemberColor = (typeof MEMBER_COLORS)[number];

export const MAX_GROUP_MEMBERS = MEMBER_COLORS.length;

export function memberColor(index: number): MemberColor {
  const color = MEMBER_COLORS[index];
  if (!color) throw new RangeError(`メンバーの色がありません: ${index}`);
  return color;
}
