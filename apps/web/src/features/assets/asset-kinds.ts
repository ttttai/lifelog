import type { AssetAccount, AssetKind, Group } from "@lifelog/contract";
import { ownerName } from "../../lib/member-owner";

/** shadesは、口座ごとに塗り分ける同系色。最初の色は、種類の色にする。 */
export const assetKinds: Record<
  AssetKind,
  { label: string; shades: string[] }
> = {
  // Tailwindが拾えるように、クラス名は組み立てずに書く。
  bank: {
    label: "銀行口座",
    shades: [
      "bg-category-blue",
      "bg-blue-300",
      "bg-blue-900",
      "bg-blue-400",
      "bg-blue-700",
      "bg-blue-200",
    ],
  },
  securities: {
    label: "証券",
    shades: [
      "bg-category-teal",
      "bg-teal-300",
      "bg-teal-900",
      "bg-teal-400",
      "bg-teal-700",
      "bg-teal-200",
    ],
  },
  pension: {
    label: "年金",
    shades: [
      "bg-asset-pension",
      "bg-purple-300",
      "bg-purple-900",
      "bg-purple-400",
      "bg-purple-700",
      "bg-purple-200",
    ],
  },
  cash: {
    label: "現金",
    shades: [
      "bg-category-slate",
      "bg-slate-300",
      "bg-slate-900",
      "bg-slate-400",
      "bg-slate-700",
      "bg-slate-200",
    ],
  },
};

export const kindColor = (kind: AssetKind) => assetKinds[kind].shades[0];

/** 口座の色。メンバーで絞っても変わらないように、すべての口座の中の順番で決める。 */
export function accountColor(account: AssetAccount, all: AssetAccount[]) {
  const { shades } = assetKinds[account.kind];
  const index = all
    .filter(({ kind }) => kind === account.kind)
    .findIndex(({ id }) => id === account.id);
  return shades[index % shades.length];
}

/** 二人の口座を選ぶときと、持ち主として出すときの名前。 */
export const SHARED = "ふたり";

/** 誰の口座か。一人のグループでは、書かなくてもわかるのでundefined。 */
export const accountOwner = (
  { memberId }: AssetAccount,
  { members }: Group,
): string | undefined => {
  if (memberId === null) return SHARED;
  return members.length > 1 ? ownerName(memberId, members) : undefined;
};
