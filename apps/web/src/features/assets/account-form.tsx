import {
  ASSET_KINDS,
  type AssetAccountDraft,
  assetAccountRequestSchema,
  type Group,
} from "@lifelog/contract";
import { ChoiceField } from "../../components/choice-field";
import { FormRow } from "../../components/form-row";
import { inputClass } from "../../components/input-class";
import { TextField } from "../../components/text-field";
import { type SaveDraft, useDraftForm } from "../../components/use-draft-form";
import { cn } from "../../lib/cn";
import { selfFirst } from "../../lib/member-owner";
import { type ParsedDraft, parseDraft } from "../../lib/parse-draft";
import { useYenInput } from "../../lib/use-yen-input";
import { assetKinds, SHARED } from "./asset-kinds";
import { parseAssetAmount } from "./record-values";

// メンバーの番号と重ならない値。
const SHARED_VALUE = "shared";

/** amountは、カンマで区切った入力のまま。 */
export type AccountValues = AssetAccountDraft & { amount: string };

function parse({
  amount: text,
  ...account
}: AccountValues): ParsedDraft<AccountValues> {
  const parsed = parseDraft(assetAccountRequestSchema, account);
  const { error } = parseAssetAmount(text);
  if (parsed.errors || error !== undefined) {
    return {
      errors: {
        ...parsed.errors,
        ...(error !== undefined && { amount: error }),
      },
    };
  }
  return { draft: { ...parsed.draft, amount: text } };
}

type Props = {
  /** 保存ボタンのformに渡すid。 */
  id: string;
  group: Group;
  initialValues: AssetAccountDraft;
  /** 一緒に入れる、月末の金額の名前。省略すると、金額の欄を出さない。 */
  amountLabel?: string;
  onSave: SaveDraft<AccountValues>;
};

/** 口座の名前、種類、誰の口座か。見出しと保存ボタンは、使う側で置く。 */
export function AccountForm({
  id,
  group,
  initialValues,
  amountLabel,
  onSave,
}: Props) {
  const {
    values,
    errors,
    readOnly,
    change,
    fieldId,
    invalid,
    errorOf,
    formProps,
    failure,
  } = useDraftForm<AccountValues, AccountValues>({
    id,
    // 欄を出さないときは、確かめても通る値にしておく。
    initialValues: { ...initialValues, amount: amountLabel ? "" : "0" },
    parse,
    onSave,
  });
  const members = selfFirst(group);
  const amountInput = useYenInput((amount) =>
    change((current) => ({ ...current, amount }), "amount"),
  );

  return (
    <form {...formProps}>
      {failure}
      <div className="mt-1.5">
        <TextField
          label="名前"
          name="name"
          autoComplete="off"
          value={values.name}
          readOnly={readOnly}
          error={errors.name}
          className="pt-0.5 pb-3"
          onChange={({ target }) =>
            change((current) => ({ ...current, name: target.value }), "name")
          }
        />
      </div>
      <ChoiceField
        id={fieldId("kind")}
        name="kind"
        label="種類"
        options={ASSET_KINDS.map((kind) => ({
          value: kind,
          label: assetKinds[kind].label,
        }))}
        value={values.kind}
        error={errors.kind}
        readOnly={readOnly}
        onChange={(kind) => change((current) => ({ ...current, kind }), "kind")}
      />
      {members.length > 1 && (
        <ChoiceField
          id={fieldId("memberId")}
          label="誰の口座"
          options={[
            ...members.map(({ id, displayName }) => ({
              value: id,
              label: displayName,
            })),
            { value: SHARED_VALUE, label: SHARED },
          ]}
          value={values.memberId ?? SHARED_VALUE}
          error={errors.memberId}
          readOnly={readOnly}
          onChange={(value) =>
            change(
              (current) => ({
                ...current,
                memberId: value === SHARED_VALUE ? null : value,
              }),
              "memberId",
            )
          }
        />
      )}
      {amountLabel && (
        <FormRow
          label={amountLabel}
          htmlFor={fieldId("amount")}
          errors={errorOf("amount")}
        >
          <span className="flex min-w-0 items-center text-base font-medium">
            <span aria-hidden="true">￥</span>
            <input
              id={fieldId("amount")}
              name="amount"
              placeholder="0"
              // 中身に合わせて幅を変えられないブラウザでも、記号から離れすぎないようにする。
              size={Math.max(values.amount.length, 1)}
              value={values.amount}
              readOnly={readOnly}
              className={cn(
                inputClass,
                "field-sizing-content min-w-4 tabular-nums",
              )}
              {...invalid("amount")}
              {...amountInput}
            />
          </span>
        </FormRow>
      )}
      <p className="mt-4 text-xs/[19px] text-pretty text-sub">
        グラフの色は種類で決まります。
        {members.length > 1 &&
          `「${SHARED}」の口座は「全体」だけに出し、${members.map(({ displayName }) => displayName).join("と")}の画面には入れません。`}
      </p>
    </form>
  );
}
