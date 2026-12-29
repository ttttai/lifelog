import {
  FIRST_DATE,
  type Group,
  isCalendarDate,
  LAST_DATE,
  type LocalDate,
  type TodoDraft,
  todoProblemMessage,
} from "@lifelog/contract";
import { type ReactNode, useRef } from "react";
import { Chevron } from "../../components/chevron";
import { errorId, FormRow } from "../../components/form-row";
import { inputClass, pickerClass } from "../../components/input-class";
import { NoteField } from "../../components/note-field";
import { OwnerField } from "../../components/owner-field";
import { TextField } from "../../components/text-field";
import {
  isIncompleteDate,
  type SaveDraft,
  useDraftForm,
} from "../../components/use-draft-form";
import type { AddDraft } from "../../lib/add-draft";
import { cn } from "../../lib/cn";
import type { DraftErrors, ParsedDraft } from "../../lib/parse-draft";
import {
  checkValues,
  type LinkedEvent,
  type TodoFormValues,
} from "./todo-form-values";

/** 紐づける予定を選ぶ画面。 */
export type EventPickerSlot = {
  isOpen: boolean;
  open: () => void;
  close: () => void;
  /** 置いている間、開いている。 */
  render: (props: {
    selected: LinkedEvent | null;
    /** 最初に、この日の月を出す。 */
    near?: LocalDate;
    /** nullは紐づけなし。 */
    onSelect: (event: LinkedEvent | null) => void;
    onClose: () => void;
    onReturnFocus: () => void;
  }) => ReactNode;
};

type Props = {
  id: string;
  group: Group;
  initialValues: TodoFormValues;
  /** 開いたときから出しておく理由。 */
  initialErrors?: DraftErrors<TodoDraft>;
  /** 一番上に出すもの。 */
  header?: (draft: AddDraft) => ReactNode;
  eventPicker: EventPickerSlot;
  onSave: SaveDraft<TodoDraft>;
};

function parse(
  values: TodoFormValues,
  form: HTMLFormElement,
): ParsedDraft<TodoDraft> {
  const parsed = checkValues(values);
  // 締切日なしとは区別する。
  return isIncompleteDate(form, "dueDate")
    ? {
        errors: {
          ...parsed.errors,
          dueDate: todoProblemMessage("dueDate", "invalid_date"),
        },
      }
    : parsed;
}

/** 見出しは、読み込み中などの表示と入れ替わっても残るように、使う側で置く。 */
export function TodoForm({
  id,
  group,
  initialValues,
  initialErrors,
  header,
  eventPicker,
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
  } = useDraftForm({ id, initialValues, initialErrors, parse, onSave });
  const dueDateInput = useRef<HTMLInputElement>(null);
  const eventButton = useRef<HTMLButtonElement>(null);
  const eventTitle = values.event ? values.event.title : "なし";

  return (
    <>
      {header?.({ title: values.title, memberId: values.memberId })}
      <form {...form.formProps}>
        {form.failure}
        <div className="mt-1.5">
          <TextField
            label="タイトル"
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
        <FormRow
          label="締切日（なしでもよい）"
          htmlFor={fieldId("dueDate")}
          wraps
          errors={errorOf("dueDate")}
        >
          <div className="ml-auto flex flex-wrap items-center justify-end">
            <input
              ref={dueDateInput}
              type="date"
              id={fieldId("dueDate")}
              name="dueDate"
              min={FIRST_DATE}
              max={LAST_DATE}
              value={values.dueDate}
              readOnly={readOnly}
              onChange={({ target }) =>
                change((v) => ({ ...v, dueDate: target.value }), "dueDate")
              }
              className={cn(
                pickerClass,
                "min-w-[7rem] [&::-webkit-calendar-picker-indicator]:ml-0",
              )}
              {...invalid("dueDate")}
            />
            {/* スマホの日付の選択には、消す操作がないことがある。 */}
            {values.dueDate && (
              <button
                type="button"
                aria-label="締切日を消す"
                aria-disabled={readOnly || undefined}
                onClick={() => {
                  if (readOnly) return;
                  change((v) => ({ ...v, dueDate: "" }), "dueDate");
                  // 押したボタンは消える。
                  dueDateInput.current?.focus();
                }}
                className="min-h-11 shrink-0 cursor-pointer pl-1 text-xs text-link"
              >
                消す
              </button>
            )}
          </div>
        </FormRow>
        <OwnerField
          id={fieldId("memberId")}
          label="担当者"
          group={group}
          value={values.memberId}
          readOnly={readOnly}
          error={errors.memberId}
          onChange={(memberId) =>
            change((v) => ({ ...v, memberId }), "memberId")
          }
        />
        <FormRow label="紐づく予定" errors={errorOf("eventId")}>
          <button
            ref={eventButton}
            type="button"
            name="eventId"
            aria-label={`紐づく予定: ${eventTitle}`}
            aria-haspopup="dialog"
            aria-describedby={errors.eventId && errorId(fieldId("eventId"))}
            data-invalid={errors.eventId ? "" : undefined}
            aria-disabled={readOnly || undefined}
            onClick={() => {
              if (!readOnly) eventPicker.open();
            }}
            className={cn(
              inputClass,
              "flex flex-1 cursor-pointer items-center justify-end gap-2 py-2 pr-0.5",
              errors.eventId && "text-danger",
            )}
          >
            <span className="line-clamp-2 min-w-0 wrap-anywhere">
              {eventTitle}
            </span>
            <Chevron />
          </button>
        </FormRow>
        <NoteField
          id={fieldId("note")}
          value={values.note}
          readOnly={readOnly}
          error={errors.note}
          onChange={(note) => change((v) => ({ ...v, note }), "note")}
        />
      </form>
      {eventPicker.isOpen &&
        eventPicker.render({
          selected: values.event,
          // 年を打っている途中は「0002-01-24」のような値になる。
          near: isCalendarDate(values.dueDate) ? values.dueDate : undefined,
          onSelect: (event) => {
            change((v) => ({ ...v, event }), "eventId");
            eventPicker.close();
          },
          onClose: eventPicker.close,
          onReturnFocus: () => eventButton.current?.focus(),
        })}
    </>
  );
}
