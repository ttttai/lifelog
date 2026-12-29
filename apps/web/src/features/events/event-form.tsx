import {
  type EventDraft,
  eventProblemMessage,
  FIRST_DATE,
  type Group,
  LAST_DATE,
  type Recurrence,
} from "@lifelog/contract";
import { type ReactNode, useRef } from "react";
import { CategoryField } from "../../components/category-field";
import { Chevron } from "../../components/chevron";
import { FormRow } from "../../components/form-row";
import { inputClass, pickerClass } from "../../components/input-class";
import { NoteField } from "../../components/note-field";
import { OwnerField } from "../../components/owner-field";
import { TextField } from "../../components/text-field";
import { Switch } from "../../components/ui/switch";
import {
  isIncompleteDate,
  type SaveDraft,
  useDraftForm,
} from "../../components/use-draft-form";
import type { AddDraft } from "../../lib/add-draft";
import type { CategoryPickerSlot } from "../../lib/category-choice";
import { cn } from "../../lib/cn";
import type { ParsedDraft } from "../../lib/parse-draft";
import {
  changeEndDate,
  changeEndTime,
  changeStartDate,
  changeStartTime,
  checkValues,
  type EventFormValues,
} from "./event-form-values";
import { recurrenceLabels } from "./recurrence-label";

type Props = {
  id: string;
  group: Group;
  initialValues: EventFormValues;
  /** 一番上に出すもの。 */
  header?: (draft: AddDraft) => ReactNode;
  categoryPicker: CategoryPickerSlot;
  onSave: SaveDraft<EventDraft>;
};

function parse(
  values: EventFormValues,
  form: HTMLFormElement,
): ParsedDraft<EventDraft> {
  const parsed = checkValues(values);
  // 「終わりなし」とは区別する。
  return isIncompleteDate(form, "recurrenceUntil")
    ? {
        errors: {
          ...parsed.errors,
          recurrenceUntil: eventProblemMessage(
            "recurrenceUntil",
            "invalid_date",
          ),
        },
      }
    : parsed;
}

/** 見出しは、読み込み中などの表示と入れ替わっても残るように、使う側で置く。 */
export function EventForm({
  id,
  group,
  initialValues,
  header,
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
  } = useDraftForm({ id, initialValues, parse, onSave });
  const categoryButton = useRef<HTMLButtonElement>(null);
  const changePeriod = (
    update: (current: EventFormValues) => EventFormValues,
  ) =>
    change(
      update,
      "startDate",
      "endDate",
      "startTime",
      "endTime",
      "recurrenceUntil",
    );

  return (
    <>
      {header?.({
        title: values.title,
        memberId: values.memberId,
        category: values.category,
      })}
      <form {...form.formProps}>
        {form.failure}
        <div className="mt-1.5">
          <TextField
            label="予定名"
            name="title"
            autoComplete="off"
            value={values.title}
            readOnly={readOnly}
            error={errors.title}
            className="pt-0.5 pb-3"
            onChange={({ target }) =>
              change((v) => ({ ...v, title: target.value }), "title")
            }
          />
        </div>
        <FormRow label="終日" htmlFor={`${id}-allDay`}>
          <Switch
            id={`${id}-allDay`}
            checked={values.allDay}
            readOnly={readOnly}
            onChange={(allDay) => changePeriod((v) => ({ ...v, allDay }))}
          />
        </FormRow>
        <FormRow
          label="開始"
          wraps
          errors={
            <>
              {errorOf("startDate")}
              {errorOf("startTime")}
            </>
          }
        >
          <div className="ml-auto flex min-w-0 flex-wrap justify-end gap-x-2">
            <input
              type="date"
              name="startDate"
              aria-label="開始日"
              min={FIRST_DATE}
              max={LAST_DATE}
              value={values.startDate}
              readOnly={readOnly}
              onChange={({ target }) =>
                changePeriod((v) => changeStartDate(v, target.value))
              }
              className={pickerClass}
              {...invalid("startDate")}
            />
            {!values.allDay && (
              <input
                type="time"
                name="startTime"
                aria-label="開始時刻"
                value={values.startTime}
                readOnly={readOnly}
                onChange={({ target }) =>
                  changePeriod((v) => changeStartTime(v, target.value))
                }
                className={pickerClass}
                {...invalid("startTime")}
              />
            )}
          </div>
        </FormRow>
        <FormRow
          label="終了"
          wraps
          errors={
            <>
              {errorOf("endDate")}
              {errorOf("endTime")}
            </>
          }
        >
          <div className="ml-auto flex min-w-0 flex-wrap justify-end gap-x-2">
            <input
              type="date"
              name="endDate"
              aria-label="終了日"
              min={FIRST_DATE}
              max={LAST_DATE}
              value={values.endDate}
              readOnly={readOnly}
              onChange={({ target }) =>
                changePeriod((v) => changeEndDate(v, target.value))
              }
              className={pickerClass}
              {...invalid("endDate")}
            />
            {!values.allDay && (
              <input
                type="time"
                name="endTime"
                aria-label="終了時刻"
                value={values.endTime}
                readOnly={readOnly}
                onChange={({ target }) =>
                  changePeriod((v) => changeEndTime(v, target.value))
                }
                className={pickerClass}
                {...invalid("endTime")}
              />
            )}
          </div>
        </FormRow>
        <OwnerField
          id={fieldId("memberId")}
          label="誰の予定"
          group={group}
          value={values.memberId}
          readOnly={readOnly}
          error={errors.memberId}
          onChange={(memberId) =>
            change((v) => ({ ...v, memberId }), "memberId")
          }
        />
        <CategoryField
          ref={categoryButton}
          id={fieldId("categoryId")}
          value={values.category}
          error={errors.categoryId}
          readOnly={readOnly}
          onOpen={categoryPicker.open}
        />
        <FormRow
          label="繰り返し"
          htmlFor={fieldId("recurrence")}
          errors={errorOf("recurrence")}
        >
          <div className="relative flex min-w-0 flex-1">
            <select
              id={fieldId("recurrence")}
              name="recurrence"
              value={values.recurrence}
              aria-disabled={readOnly || undefined}
              onChange={({ target }) =>
                change(
                  (v) => ({ ...v, recurrence: target.value as Recurrence }),
                  "recurrence",
                  "recurrenceUntil",
                )
              }
              className={cn(
                inputClass,
                "flex-1 cursor-pointer appearance-none pr-[18px] [text-align-last:right]",
              )}
              {...invalid("recurrence")}
            >
              {Object.entries(recurrenceLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <Chevron className="pointer-events-none absolute inset-y-0 right-0.5 my-auto" />
          </div>
        </FormRow>
        {values.recurrence !== "none" && (
          <FormRow
            label="繰り返しの終了日"
            htmlFor={fieldId("recurrenceUntil")}
            wraps
            errors={errorOf("recurrenceUntil")}
          >
            <input
              type="date"
              id={fieldId("recurrenceUntil")}
              name="recurrenceUntil"
              min={FIRST_DATE}
              max={LAST_DATE}
              value={values.recurrenceUntil}
              readOnly={readOnly}
              onChange={({ target }) =>
                change(
                  (v) => ({ ...v, recurrenceUntil: target.value }),
                  "recurrenceUntil",
                )
              }
              className={cn(pickerClass, "ml-auto min-w-[7rem]")}
              {...invalid("recurrenceUntil")}
            />
          </FormRow>
        )}
        <FormRow
          label="場所"
          htmlFor={fieldId("location")}
          errors={errorOf("location")}
        >
          <input
            id={fieldId("location")}
            name="location"
            autoComplete="off"
            placeholder="入力する"
            value={values.location}
            readOnly={readOnly}
            onChange={({ target }) =>
              change((v) => ({ ...v, location: target.value }), "location")
            }
            className={cn(inputClass, "flex-1")}
            {...invalid("location")}
          />
        </FormRow>
        <NoteField
          id={fieldId("note")}
          value={values.note}
          readOnly={readOnly}
          error={errors.note}
          onChange={(note) => change((v) => ({ ...v, note }), "note")}
        />
      </form>
      {/* カテゴリを追加するフォームも入るので、このフォームの外に置く。
          ポータルでも、中に置くと、送信がこのフォームまで届く。 */}
      {categoryPicker.isOpen &&
        categoryPicker.render({
          kind: "event",
          selected: values.category,
          saved: initialValues.category,
          onSelect: (category) => {
            change((v) => ({ ...v, category }), "categoryId");
            categoryPicker.close();
          },
          onClose: categoryPicker.close,
          onReturnFocus: () => categoryButton.current?.focus(),
        })}
    </>
  );
}
