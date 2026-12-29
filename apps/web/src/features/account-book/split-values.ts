import {
  type Group,
  remainingShare,
  type Share,
  type Split,
  splitAmount,
} from "@lifelog/contract";
import type { TransactionInput } from "../../lib/add-draft";
import { selfFirst } from "../../lib/member-owner";
import { formatTypedYen, parseYen } from "../../lib/yen";

/** 金額と、その分け方の入力。支出と固定費で同じものを使う。 */
export type SplitInput = Pick<
  TransactionInput,
  "amount" | "memberId" | "splitMethod" | "bearerId" | "customShare"
>;

/** 入力欄に出す金額。 */
export const toText = (amount: number) =>
  formatTypedYen(String(amount), 0).text;

/** 保存した分け方を、入力に戻す。 */
export function splitValues(
  split: Split,
  payerId: string,
  group: Group,
): Partial<SplitInput> {
  switch (split.method) {
    case "single":
      return {
        splitMethod: "single",
        // 払った人と同じなら、払った人を直したときに一緒に変える。
        bearerId: split.memberId === payerId ? undefined : split.memberId,
      };
    case "half":
      return { splitMethod: "half" };
    case "custom": {
      // どちらを入力したかは残っていないので、先に並べる方にする。
      const first = selfFirst(group)[0]?.id;
      const share = split.shares.find(({ memberId }) => memberId === first);
      return {
        splitMethod: "custom",
        customShare: share && {
          memberId: share.memberId,
          amount: toText(share.amount),
        },
      };
    }
  }
}

export const bearerOf = ({ bearerId, memberId }: SplitInput) =>
  bearerId ?? memberId;

/** 空にした欄は、まだ入力していないものとして扱う。 */
export const typedShare = (
  memberId: string,
  amount: string,
): SplitInput["customShare"] =>
  amount.trim() ? { memberId, amount } : undefined;

/** 「カスタム」の欄に出す文字。入力した分の残りを、もう片方に入れる。 */
export function customShareTexts(
  { amount, customShare }: SplitInput,
  memberIds: string[],
): { memberId: string; amount: string }[] {
  const total = parseYen(amount);
  const typed = customShare && parseYen(customShare.amount);
  const rest =
    total !== undefined && typed !== undefined
      ? remainingShare(total, typed)
      : undefined;
  return memberIds.map((memberId) => ({
    memberId,
    amount:
      memberId === customShare?.memberId
        ? customShare.amount
        : rest === undefined
          ? ""
          : toText(rest),
  }));
}

function customShares(
  values: SplitInput,
  memberIds: string[],
): { memberId: string; amount: number | undefined }[] {
  const typedId = values.customShare?.memberId ?? memberIds[0];
  return (
    customShareTexts(values, memberIds)
      .map(({ memberId, amount }) => ({ memberId, amount: parseYen(amount) }))
      // 残りがないときは入力した分だけを送り、合計が合わないことを理由にする。
      .filter(
        ({ memberId, amount }) => memberId === typedId || amount !== undefined,
      )
  );
}

/** 「一人」と「割り勘」の、それぞれの負担額。金額を読み取れなければundefined。 */
export function plannedShares(
  values: SplitInput,
  memberIds: string[],
): Share[] | undefined {
  const amount = parseYen(values.amount);
  if (amount === undefined || values.splitMethod === "custom") return undefined;
  return splitAmount({
    amount,
    payerId: values.memberId,
    memberIds,
    split:
      values.splitMethod === "single"
        ? { method: "single", memberId: bearerOf(values) }
        : { method: "half" },
  });
}

/** 確かめる前の、分け方の下書き。 */
export const splitDraft = (values: SplitInput, memberIds: string[]) => ({
  method: values.splitMethod,
  memberId: bearerOf(values),
  shares: customShares(values, memberIds),
});
