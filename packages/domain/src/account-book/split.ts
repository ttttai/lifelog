export type Share = { memberId: string; amount: number };

export type Split =
  | { method: "single"; memberId: string }
  | { method: "half" }
  | { method: "custom"; shares: Share[] };

export const SPLIT_METHODS = [
  "single",
  "half",
  "custom",
] as const satisfies Split["method"][];

export type SplitMethod = (typeof SPLIT_METHODS)[number];

export type ShareProblem =
  "invalid_share" | "duplicate_member" | "share_total_mismatch";

/** 負担額どうしの決まりだけを確かめる。グループのメンバーかどうかは見ない。 */
export function shareProblem(
  amount: number,
  shares: Share[],
): ShareProblem | undefined {
  if (
    shares.some((share) => !Number.isInteger(share.amount) || share.amount < 0)
  ) {
    return "invalid_share";
  }
  if (new Set(shares.map(({ memberId }) => memberId)).size < shares.length) {
    return "duplicate_member";
  }
  const total = shares.reduce((sum, share) => sum + share.amount, 0);
  return total === amount ? undefined : "share_total_mismatch";
}

/**
 * メンバー全員の負担額を、memberIdsの順に返す。合計は必ずamountと同じになる。
 * 割り勘で余る1円は、誰が保存しても同じ結果になるように、最初の人の負担にする。
 * memberIdsは参加した順で、最初はグループを作った人になる。
 * 決まりに合わない分け方ならundefined。amountは確かめた金額であること。
 */
export function splitAmount({
  amount,
  memberIds,
  split,
}: {
  amount: number;
  memberIds: string[];
  split: Split;
}): Share[] | undefined {
  // 相手がいなければ、分けられない。
  if (memberIds.length === 1 && split.method !== "single") return undefined;

  const sharesBy = (amountOf: (memberId: string) => number) =>
    memberIds.map((memberId) => ({ memberId, amount: amountOf(memberId) }));

  switch (split.method) {
    case "single":
      return memberIds.includes(split.memberId)
        ? sharesBy((id) => (id === split.memberId ? amount : 0))
        : undefined;
    case "half": {
      const each = Math.floor(amount / memberIds.length);
      const rest = amount - each * memberIds.length;
      return sharesBy((id) => (id === memberIds[0] ? each + rest : each));
    }
    case "custom": {
      if (shareProblem(amount, split.shares)) return undefined;
      const amounts = new Map(
        split.shares.map((share) => [share.memberId, share.amount]),
      );
      return split.shares.every(({ memberId }) => memberIds.includes(memberId))
        ? sharesBy((id) => amounts.get(id) ?? 0)
        : undefined;
    }
  }
}

/**
 * 2人で分けて、片方の負担額をtypedにしたときの、もう片方の負担額。
 * typedが負担額として正しくないか、amountを超えていればundefined。
 */
export function remainingShare(
  amount: number,
  typed: number,
): number | undefined {
  return Number.isInteger(typed) && typed >= 0 && typed <= amount
    ? amount - typed
    : undefined;
}

/**
 * 選んだ分け方が同じか。書いていないメンバーの負担は0円とみなすので、
 * 保存した後にメンバーが増えても変わらない。
 */
export function hasSameSplit(a: Split, b: Split): boolean {
  if (a.method === "single") {
    return b.method === "single" && a.memberId === b.memberId;
  }
  if (a.method === "half" || b.method !== "custom") {
    return a.method === b.method;
  }
  const amountIn = (shares: Share[], memberId: string) =>
    shares.find((share) => share.memberId === memberId)?.amount ?? 0;
  return [...a.shares, ...b.shares].every(
    ({ memberId }) =>
      amountIn(a.shares, memberId) === amountIn(b.shares, memberId),
  );
}

/** 保存した分け方と負担額を、splitAmountに渡せる形に戻す。 */
export function splitFrom(method: SplitMethod, shares: Share[]): Split {
  switch (method) {
    case "single": {
      const bearer = shares.find((share) => share.amount > 0);
      if (!bearer) throw new Error("全額を負担する人がいません");
      return { method, memberId: bearer.memberId };
    }
    case "half":
      return { method };
    case "custom":
      return { method, shares };
  }
}
