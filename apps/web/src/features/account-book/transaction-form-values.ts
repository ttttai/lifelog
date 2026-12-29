import {
  type Group,
  type LocalDate,
  remainingShare,
  type Share,
  type Split,
  splitAmount,
  type Transaction,
  type TransactionDraft,
  type TransactionKind,
  transactionDraftSchema,
} from "@lifelog/contract";
import type { TransactionInput } from "../../lib/add-draft";
import { selfFirst } from "../../lib/member-owner";
import { type ParsedDraft, parseDraft } from "../../lib/parse-draft";
import { formatTypedYen, parseYen } from "../../lib/yen";

const toText = (amount: number) => formatTypedYen(String(amount), 0).text;

export const newValues = (
  day: LocalDate,
  myMemberId: string,
): TransactionInput => ({
  amount: "",
  date: day,
  memberId: myMemberId,
  note: "",
  categories: {},
  splitMethod: "single",
});

export function editValues(
  transaction: Transaction,
  group: Group,
): TransactionInput {
  const { kind, categoryId, category, memberId } = transaction;
  return {
    ...newValues(transaction.date, memberId),
    amount: toText(transaction.amount),
    note: transaction.note ?? "",
    categories: { [kind]: { id: categoryId, ...category } },
    ...(kind === "expense" && splitValues(transaction.split, memberId, group)),
  };
}

function splitValues(
  split: Split,
  payerId: string,
  group: Group,
): Partial<TransactionInput> {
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

export const bearerOf = ({ bearerId, memberId }: TransactionInput) =>
  bearerId ?? memberId;

/** 空にした欄は、まだ入力していないものとして扱う。 */
export const changeShare = (
  values: TransactionInput,
  memberId: string,
  amount: string,
): TransactionInput => ({
  ...values,
  customShare: amount.trim() ? { memberId, amount } : undefined,
});

/** 「カスタム」の欄に出す文字。入力した分の残りを、もう片方に入れる。 */
export function customShareTexts(
  { amount, customShare }: TransactionInput,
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
  values: TransactionInput,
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
  values: TransactionInput,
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

/** APIと同じ規則で確かめる。 */
export function checkValues(
  kind: TransactionKind,
  values: TransactionInput,
  memberIds: string[],
): ParsedDraft<TransactionDraft> {
  const amount = parseYen(values.amount);
  const category = values.categories[kind];
  const input = {
    kind,
    amount,
    date: values.date,
    categoryId: category?.id,
    memberId: values.memberId,
    note: values.note,
    // 収入では読まれない。
    split: {
      method: values.splitMethod,
      memberId: bearerOf(values),
      shares: customShares(values, memberIds),
    },
  };
  const parsed = parseDraft(transactionDraftSchema, input);
  if (!parsed.errors) return parsed;
  // 空の項目があると、ほかの項目の決まりまで確かめられない。仮の値で確かめ直して、
  // 理由を一度に出す。
  const rest = parseDraft(transactionDraftSchema, {
    ...input,
    amount: amount ?? 0,
    categoryId: category?.id ?? "",
  });
  return { errors: { ...rest.errors, ...parsed.errors } };
}
