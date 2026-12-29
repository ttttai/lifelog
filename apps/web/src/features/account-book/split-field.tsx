import type { Group, SplitMethod } from "@lifelog/contract";
import { ChoiceField } from "../../components/choice-field";
import { FieldError, invalidProps } from "../../components/form-row";
import { MemberField } from "../../components/member-field";
import type { TransactionInput } from "../../lib/add-draft";
import { cn } from "../../lib/cn";
import { selfFirst } from "../../lib/member-owner";
import { formatYen } from "../../lib/yen";
import {
  bearerOf,
  changeShare,
  customShareTexts,
  plannedShares,
} from "./transaction-form-values";
import { useYenInput } from "./use-yen-input";

export const SPLIT_OPTIONS: { value: SplitMethod; label: string }[] = [
  { value: "single", label: "一人" },
  { value: "half", label: "割り勘" },
  { value: "custom", label: "カスタム" },
];

const rowClass =
  "flex min-h-11 flex-wrap items-center justify-between gap-x-3 text-sm";
// 文字を大きくして金額と並べられなくなったら、名前を1文字ずつ折り返さずに、金額を次の行に送る。
const nameClass = "min-w-0 flex-[1_1_7em] wrap-anywhere";
const amountClass =
  "ml-auto max-w-full text-[min(1rem,8.75vw)]/normal font-bold";

type Props = {
  id: string;
  group: Group;
  values: TransactionInput;
  error?: string;
  readOnly: boolean;
  onChange: (update: (current: TransactionInput) => TransactionInput) => void;
};

/** 負担の分け方と、それぞれの負担額。 */
export function SplitField({
  id,
  group,
  values,
  error,
  readOnly,
  onChange,
}: Props) {
  const members = selfFirst(group);
  const isCustom = values.splitMethod === "custom";

  return (
    <>
      <ChoiceField
        id={`${id}-method`}
        name="split"
        label="負担の分け方"
        options={SPLIT_OPTIONS}
        value={values.splitMethod}
        // 「カスタム」では、入力した欄に理由を付ける。
        error={isCustom ? undefined : error}
        readOnly={readOnly}
        onChange={(splitMethod) => onChange((v) => ({ ...v, splitMethod }))}
      />
      {values.splitMethod === "single" && (
        <MemberField
          id={`${id}-bearer`}
          label="負担する人"
          group={group}
          value={bearerOf(values)}
          readOnly={readOnly}
          onChange={(bearerId) => onChange((v) => ({ ...v, bearerId }))}
        />
      )}
      <div className="-mx-1 my-1 rounded-[10px] bg-surface px-[14px]">
        {isCustom ? (
          <CustomShares
            id={id}
            members={members}
            values={values}
            error={error}
            readOnly={readOnly}
            onChange={(memberId, amount) =>
              onChange((v) => changeShare(v, memberId, amount))
            }
          />
        ) : (
          <PlannedShares members={members} values={values} />
        )}
      </div>
      {isCustom && (
        <div className="pt-1.5">
          <FieldError id={id} error={error} />
          <p className="pb-2 text-xs text-sub">
            片方を入力すると、残りがもう片方に入ります
          </p>
        </div>
      )}
    </>
  );
}

function PlannedShares({
  members,
  values,
}: {
  members: Group["members"];
  values: TransactionInput;
}) {
  const shares = plannedShares(
    values,
    members.map(({ id }) => id),
  );
  return (
    <dl>
      {members.map(({ id, displayName }) => {
        const share = shares?.find(({ memberId }) => memberId === id);
        return (
          <div key={id} className={rowClass}>
            <dt className={nameClass}>{displayName}の負担</dt>
            <dd className={amountClass}>
              {share ? formatYen(share.amount) : "–"}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

function CustomShares({
  id,
  members,
  values,
  error,
  readOnly,
  onChange,
}: {
  id: string;
  members: Group["members"];
  values: TransactionInput;
  error?: string;
  readOnly: boolean;
  onChange: (memberId: string, amount: string) => void;
}) {
  const texts = customShareTexts(
    values,
    members.map(({ id }) => id),
  );
  const typedId = values.customShare?.memberId ?? members[0]?.id;
  return members.map(({ id: memberId, displayName }) => (
    <ShareInput
      key={memberId}
      id={id}
      label={`${displayName}の負担`}
      value={texts.find((each) => each.memberId === memberId)?.amount ?? ""}
      error={memberId === typedId ? error : undefined}
      readOnly={readOnly}
      onChange={(amount) => onChange(memberId, amount)}
    />
  ));
}

function ShareInput({
  id,
  label,
  value,
  error,
  readOnly,
  onChange,
}: {
  /** 理由の要素のもとになるid。 */
  id: string;
  label: string;
  value: string;
  error?: string;
  readOnly: boolean;
  onChange: (amount: string) => void;
}) {
  return (
    // 行のどこを押しても入力できるようにする。
    <label className={cn(rowClass, "cursor-text")}>
      <span className={nameClass}>{label}</span>
      <span
        className={cn(
          amountClass,
          "flex items-center border-b border-faint focus-within:border-ink focus-within:shadow-[0_1px_0_var(--color-ink)]",
          error && "border-danger-ink text-danger-ink",
        )}
      >
        <span aria-hidden="true">￥</span>
        <input
          aria-label={label}
          placeholder="0"
          // 中身に合わせて幅を変えられないブラウザでも、記号から離れすぎないようにする。
          size={Math.max(value.length, 1)}
          value={value}
          readOnly={readOnly}
          className="field-sizing-content h-8 max-w-32 min-w-4 bg-transparent text-right outline-none placeholder:text-faint"
          {...invalidProps(id, error)}
          {...useYenInput(onChange)}
        />
      </span>
    </label>
  );
}
