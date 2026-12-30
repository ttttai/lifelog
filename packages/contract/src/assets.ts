import {
  ASSET_ACCOUNT_NAME_MAX_LENGTH,
  ASSET_AMOUNT_MAX,
  ASSET_KINDS,
  type AssetAccountDraft,
  type AssetAccountProblem,
  type AssetAmountProblem,
  assetAmountProblem,
  checkAssetAccount,
} from "@lifelog/domain";
import { z } from "zod";
import { checkDraft } from "./check-draft";

/** APIと画面が同じ文言を使う。 */
export function assetAccountProblemMessage(
  _path: keyof AssetAccountDraft,
  reason: AssetAccountProblem,
): string {
  switch (reason) {
    case "empty":
      return "口座の名前を入力してください";
    case "too_long":
      return `口座の名前は${ASSET_ACCOUNT_NAME_MAX_LENGTH}文字以内で入力してください`;
    case "invalid_kind":
      return "口座の種類を選んでください";
    case "not_member":
      return "誰の口座かを選び直してください";
  }
}

function assetAmountProblemMessage(reason: AssetAmountProblem): string {
  switch (reason) {
    case "not_integer":
      return "金額は数字で入力してください";
    case "too_small":
      return "金額は0円以上で入力してください";
    case "too_large":
      return `金額は${ASSET_AMOUNT_MAX.toLocaleString("en-US")}円以下で入力してください`;
  }
}

const accountFields = z.object({
  name: z.string({ error: assetAccountProblemMessage("name", "empty") }),
  kind: z.enum(ASSET_KINDS, {
    error: assetAccountProblemMessage("kind", "invalid_kind"),
  }),
  // nullは二人の口座。
  memberId: z
    .string({ error: assetAccountProblemMessage("memberId", "not_member") })
    .nullable(),
});

export const assetAccountRequestSchema = accountFields.transform(
  checkDraft(checkAssetAccount, assetAccountProblemMessage),
);

export const assetAccountSchema = accountFields.extend({ id: z.string() });

export type AssetAccount = z.infer<typeof assetAccountSchema>;

/** 月末の1つの口座の金額。 */
export const assetAmountSchema = z
  .number({
    error: ({ input }) =>
      input === undefined
        ? "金額を入力してください"
        : assetAmountProblemMessage("not_integer"),
  })
  .superRefine((amount, context) => {
    const reason = assetAmountProblem(amount);
    if (!reason) return;
    context.addIssue({
      code: "custom",
      message: assetAmountProblemMessage(reason),
    });
  });

const balancesError = "口座ごとの金額を正しく指定してください";

export const assetRecordRequestSchema = z.object({
  balances: z
    .array(
      z.object({
        accountId: z.string({ error: balancesError }),
        amount: assetAmountSchema,
      }),
      { error: balancesError },
    )
    .min(1, { error: balancesError })
    .refine(
      (balances) =>
        new Set(balances.map(({ accountId }) => accountId)).size ===
        balances.length,
      { error: balancesError },
    ),
});

export const assetRecordSchema = z.object({
  month: z.string(),
  balances: z.array(z.object({ accountId: z.string(), amount: z.int() })),
});

export const assetsResponseSchema = z.object({
  // 種類の順。同じ種類の中は、作った順。
  accounts: z.array(assetAccountSchema),
  // 月の順。記録のない月は入らない。
  records: z.array(assetRecordSchema),
});

export type AssetsResponse = z.infer<typeof assetsResponseSchema>;
