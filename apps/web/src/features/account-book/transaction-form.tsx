import {
  FIRST_DATE,
  type Group,
  LAST_DATE,
  type TransactionDraft,
  type TransactionKind,
} from "@lifelog/contract";
import { type ReactNode, useRef, useState } from "react";
import { FormRow } from "../../components/form-row";
import { pickerClass } from "../../components/input-class";
import { MemberField } from "../../components/member-field";
import { NoteField } from "../../components/note-field";
import { type SaveDraft, useDraftForm } from "../../components/use-draft-form";
import type { TransactionInput } from "../../lib/add-draft";
import type {
  CategoryChoice,
  CategoryGridSlot,
  CategoryPickerSlot,
} from "../../lib/category-choice";
import { cn } from "../../lib/cn";
import { selfFirst } from "../../lib/member-owner";
import { AmountField } from "./amount-field";
import { AmountKeypad } from "./amount-keypad";
import { SplitField } from "./split-field";
import { checkValues } from "./transaction-form-values";
import { UsesKeypad, useAmountKeypad } from "./use-amount-keypad";

type Props = {
  id: string;
  group: Group;
  kind: TransactionKind;
  initialValues: TransactionInput;
  /** 開いたときに、金額をすぐ打てるようにするか。 */
  startsWithAmount: "always" | "touch" | "never";
  /** 一番上に出すもの。 */
  header?: (values: TransactionInput) => ReactNode;
  categoryGrid: CategoryGridSlot;
  categoryPicker: CategoryPickerSlot;
  onSave: SaveDraft<TransactionDraft>;
};

/** 見出しは、読み込み中などの表示と入れ替わっても残るように、使う側で置く。 */
export function TransactionForm({
  id,
  group,
  kind,
  initialValues,
  startsWithAmount,
  header,
  categoryGrid,
  categoryPicker,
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
    ...form
  } = useDraftForm<TransactionInput, TransactionDraft>({
    id,
    initialValues,
    parse: (values) =>
      checkValues(
        kind,
        values,
        selfFirst(group).map(({ id }) => id),
      ),
    onSave,
  });
  const keypad = useAmountKeypad(startsWithAmount !== "never");
  const focusesAmount =
    startsWithAmount === "always" ||
    (startsWithAmount === "touch" && keypad.enabled);
  // 描き直しても移り直さないように、最初に描いたときに一度だけ移す。
  const [focusAmount] = useState(() => (element: HTMLElement | null) => {
    const input = element?.querySelector("input");
    if (!input) return;
    keypad.target.current = input;
    if (focusesAmount) input.focus({ preventScroll: true });
  });
  const allCategoriesButton = useRef<HTMLButtonElement>(null);
  const category = values.categories[kind] ?? null;
  const selectCategory = (category: CategoryChoice | null) =>
    change(
      (v) => ({ ...v, categories: { ...v.categories, [kind]: category } }),
      "categoryId",
    );

  return (
    <UsesKeypad value={keypad.enabled}>
      {header?.(values)}
      {/* 項目が少なくても、キーパッドが画面の下に付くように伸ばす。 */}
      <form {...form.formProps} {...keypad.formProps} className="grow">
        {form.failure}
        <div
          ref={focusAmount}
          data-initial-focus={focusesAmount ? "" : undefined}
          className="mt-1.5"
        >
          <AmountField
            kind={kind}
            value={values.amount}
            error={errors.amount}
            readOnly={readOnly}
            // 負担額も、金額に合わせて変わる。
            onChange={(amount) =>
              change((v) => ({ ...v, amount }), "amount", "split")
            }
          />
        </div>
        {categoryGrid({
          kind,
          id: fieldId("categoryId"),
          value: category,
          error: errors.categoryId,
          readOnly,
          onSelect: selectCategory,
          onOpenAll: categoryPicker.open,
          allRef: allCategoriesButton,
        })}
        <FormRow
          label="日付"
          htmlFor={fieldId("date")}
          wraps
          errors={errorOf("date")}
        >
          <input
            type="date"
            id={fieldId("date")}
            name="date"
            min={FIRST_DATE}
            max={LAST_DATE}
            value={values.date}
            readOnly={readOnly}
            onChange={({ target }) =>
              change((v) => ({ ...v, date: target.value }), "date")
            }
            className={cn(pickerClass, "ml-auto")}
            {...invalid("date")}
          />
        </FormRow>
        {kind === "income" && (
          <MemberField
            id={fieldId("memberId")}
            label="受け取った人"
            group={group}
            value={values.memberId}
            error={errors.memberId}
            readOnly={readOnly}
            onChange={(memberId) =>
              change((v) => ({ ...v, memberId }), "memberId")
            }
          />
        )}
        {/* 相手がいなければ、分けられない。 */}
        {kind === "expense" && group.members.length > 1 && (
          <SplitField
            id={fieldId("split")}
            group={group}
            values={values}
            error={errors.split}
            readOnly={readOnly}
            onChange={(split) => change((v) => ({ ...v, ...split }), "split")}
          />
        )}
        <NoteField
          id={fieldId("note")}
          value={values.note}
          readOnly={readOnly}
          error={errors.note}
          onChange={(note) => change((v) => ({ ...v, note }), "note")}
        />
      </form>
      {keypad.isOpen && (
        <AmountKeypad
          ref={keypad.ref}
          form={id}
          target={keypad.target}
          saving={readOnly}
          onClose={keypad.close}
        />
      )}
      {/* カテゴリを追加するフォームも入るので、このフォームの外に置く。
          ポータルでも、中に置くと、送信がこのフォームまで届く。 */}
      {categoryPicker.isOpen &&
        categoryPicker.render({
          kind,
          selected: category,
          saved: initialValues.categories[kind] ?? null,
          onSelect: (category) => {
            selectCategory(category);
            categoryPicker.close();
          },
          onClose: categoryPicker.close,
          onReturnFocus: () => allCategoriesButton.current?.focus(),
        })}
    </UsesKeypad>
  );
}
