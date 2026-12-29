import type { FixedCostDraft, Group, YearMonth } from "@lifelog/contract";
import { useId, useRef } from "react";
import { CategoryField } from "../../components/category-field";
import { Chevron } from "../../components/chevron";
import { FormRow } from "../../components/form-row";
import { inputClass } from "../../components/input-class";
import { MemberField } from "../../components/member-field";
import { clampMonth, MonthField } from "../../components/month-field";
import { TextField } from "../../components/text-field";
import { type SaveDraft, useDraftForm } from "../../components/use-draft-form";
import type { CategoryPickerSlot } from "../../lib/category-choice";
import { cn } from "../../lib/cn";
import { shortMonthLabel } from "../../lib/date-label";
import { AmountField } from "./amount-field";
import {
  type ChangeNote,
  checkFixedCostValues,
  type FixedCostContentInput,
  type FixedCostInput,
} from "./fixed-cost-form-values";
import { SplitField } from "./split-field";

const DAYS = Array.from({ length: 31 }, (_, index) => index + 1);
/** 2月にも必ずある、最後の日。 */
const SAFE_DAY = 28;

type Props = {
  id: string;
  group: Group;
  initialName: string;
  initialMonth: YearMonth;
  /** 月の欄の名前と、選べる最初と最後の月。 */
  months: { label: string; min: YearMonth; max: YearMonth };
  /** 入力するまで出しておく、その月の内容。 */
  contentAt: (month: YearMonth) => FixedCostContentInput;
  /** 選んだ月から変えると何が起きるか。 */
  notesFor?: (month: YearMonth, content: FixedCostContentInput) => ChangeNote[];
  categoryPicker: CategoryPickerSlot;
  /** 選んだ月は、変えるときもstartMonthに入れて渡す。 */
  onSave: SaveDraft<FixedCostDraft>;
};

/** 見出しは、読み込み中などの表示と入れ替わっても残るように、使う側で置く。 */
export function FixedCostForm({
  id,
  group,
  initialName,
  initialMonth,
  months,
  contentAt,
  notesFor,
  categoryPicker,
  onSave,
}: Props) {
  // 途中で終了すると、選べる月が変わる。
  const shown = (values: FixedCostInput) => {
    const month = clampMonth(values.month, months);
    return { month, content: values.content ?? contentAt(month) };
  };
  const {
    values,
    errors,
    readOnly,
    change,
    fieldId,
    invalid,
    errorOf,
    ...form
  } = useDraftForm<FixedCostInput, FixedCostDraft>({
    id,
    initialValues: { name: initialName, month: initialMonth },
    parse: (values) => {
      const { month, content } = shown(values);
      return checkFixedCostValues({ ...values, month }, content, group);
    },
    onSave,
  });
  const { month, content } = shown(values);
  const changeContent = (
    changed: Partial<FixedCostContentInput>,
    ...paths: (keyof FixedCostDraft)[]
  ) =>
    change(
      (v) => ({ ...v, content: { ...shown(v).content, ...changed } }),
      ...paths,
    );
  const categoryButton = useRef<HTMLButtonElement>(null);
  const dayNoteId = useId();
  const notes = notesFor?.(month, content) ?? [];
  // 選べる月だけを出しているので、最後の月より後になるのは、選んだ後に終了したとき。
  if (values.month > months.max) {
    const last = shortMonthLabel(month, values.month);
    notes.unshift({
      text: `${last}で終了するので、変える月を${last}にしました`,
      warning: false,
    });
  }

  return (
    <>
      <form {...form.formProps}>
        {form.failure}
        <div className="mt-1.5 flex flex-col gap-3">
          <TextField
            label="名前"
            name="name"
            autoComplete="off"
            value={values.name}
            readOnly={readOnly}
            error={errors.name}
            onChange={({ target }) =>
              change((v) => ({ ...v, name: target.value }), "name")
            }
          />
          <AmountField
            kind="expense"
            value={content.amount}
            error={errors.amount}
            readOnly={readOnly}
            // 負担額も、金額に合わせて変わる。
            onChange={(amount) => changeContent({ amount }, "amount", "split")}
          />
        </div>
        <CategoryField
          ref={categoryButton}
          id={fieldId("categoryId")}
          value={content.category}
          placeholder="選択する"
          error={errors.categoryId}
          readOnly={readOnly}
          onOpen={categoryPicker.open}
        />
        <FormRow
          label="毎月の日付"
          wraps
          htmlFor={fieldId("dayOfMonth")}
          errors={
            <>
              {errorOf("dayOfMonth")}
              {content.dayOfMonth > SAFE_DAY && (
                <p id={dayNoteId} className="pb-2.5 text-xs text-sub">
                  {content.dayOfMonth}日がない月は、月末の日になります
                </p>
              )}
            </>
          }
        >
          <div className="relative flex flex-auto">
            <select
              id={fieldId("dayOfMonth")}
              name="dayOfMonth"
              value={content.dayOfMonth}
              aria-disabled={readOnly || undefined}
              onChange={({ target }) =>
                changeContent(
                  { dayOfMonth: Number(target.value) },
                  "dayOfMonth",
                )
              }
              className={cn(
                inputClass,
                "flex-1 cursor-pointer appearance-none pr-[18px] [text-align-last:right]",
              )}
              aria-describedby={
                content.dayOfMonth > SAFE_DAY ? dayNoteId : undefined
              }
              {...(errors.dayOfMonth && invalid("dayOfMonth"))}
            >
              {DAYS.map((day) => (
                <option key={day} value={day}>
                  {day}日
                </option>
              ))}
            </select>
            <Chevron className="pointer-events-none absolute inset-y-0 right-0.5 my-auto" />
          </div>
        </FormRow>
        <MemberField
          id={fieldId("memberId")}
          label="払う人"
          group={group}
          value={content.memberId}
          error={errors.memberId}
          readOnly={readOnly}
          onChange={(memberId) =>
            changeContent({ memberId }, "memberId", "split")
          }
        />
        {/* 相手がいなければ、分けられない。 */}
        {group.members.length > 1 && (
          <SplitField
            id={fieldId("split")}
            group={group}
            values={content}
            error={errors.split}
            readOnly={readOnly}
            onChange={(split) => changeContent(split, "split")}
          />
        )}
        <MonthField
          {...months}
          value={month}
          readOnly={readOnly}
          onChange={(month) =>
            change(
              (v) => ({ ...v, month }),
              // 使えるカテゴリは月で変わる。入力する前なら、すべての項目が変わる。
              "categoryId",
              ...(values.content
                ? []
                : (["amount", "dayOfMonth", "memberId", "split"] as const)),
            )
          }
        />
        <div aria-live="polite">
          {notes.map(({ text, warning }) => (
            <p
              key={text}
              className={cn(
                "pt-2 text-xs",
                warning ? "text-danger" : "text-sub",
              )}
            >
              {text}
            </p>
          ))}
        </div>
      </form>
      {/* カテゴリを追加するフォームも入るので、このフォームの外に置く。
          ポータルでも、中に置くと、送信がこのフォームまで届く。 */}
      {categoryPicker.isOpen &&
        categoryPicker.render({
          kind: "expense",
          selected: content.category,
          // 非表示のカテゴリは、選んだ月の内容にあるときだけ保存できる。
          saved: contentAt(month).category,
          onSelect: (category) => {
            changeContent({ category }, "categoryId");
            categoryPicker.close();
          },
          onClose: categoryPicker.close,
          onReturnFocus: () => categoryButton.current?.focus(),
        })}
    </>
  );
}
