import type { EventDraft, Group, Recurrence } from "@lifelog/contract";
import { type FormEvent, type Ref, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Screen } from "../../components/screen";
import { headerActionClass, SubHeader } from "../../components/sub-header";
import { TextField } from "../../components/text-field";
import { Switch } from "../../components/ui/switch";
import { ApiError } from "../../lib/api-client";
import { cn } from "../../lib/cn";
import {
  changeEndDate,
  changeEndTime,
  changeStartDate,
  changeStartTime,
  checkValues,
  type EventFormErrors,
  type EventFormValues,
  MAX_DATE,
  MIN_DATE,
} from "./event-form-values";
import { FieldError, FormRow, invalidProps } from "./form-row";
import { OwnerField } from "./owner-field";
import { recurrenceLabels } from "./recurrence-label";

// 16px未満にすると、iOSは入力のときに画面を拡大する。
const inputClass =
  "min-h-11 min-w-0 rounded-sm bg-transparent text-right text-base font-medium outline-none placeholder:font-normal placeholder:text-faint focus-visible:outline-2 focus-visible:outline-link aria-invalid:text-danger";
// iOSは、標準の見た目のままだと枠が付き、中央に寄る。
const pickerClass = cn(
  inputClass,
  "appearance-none [&::-webkit-date-and-time-value]:text-right",
);

type Props = {
  title: string;
  group: Group;
  initialValues: EventFormValues;
  saving: boolean;
  /** 保存する。失敗したらonErrorを呼ぶ。理由を別に伝えるときは、errorを省略する。 */
  onSave: (draft: EventDraft, onError: (error?: unknown) => void) => void;
  onCancel: () => void;
  saveButtonRef?: Ref<HTMLButtonElement>;
};

export function EventForm({
  title,
  group,
  initialValues,
  saving,
  onSave,
  onCancel,
  saveButtonRef,
}: Props) {
  const id = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [values, setValues] = useState(initialValues);
  const [errors, setErrors] = useState<EventFormErrors>({});
  const [failed, setFailed] = useState(false);
  // savingは描き直すまで変わらないので、その前に続けて押された分はここで防ぐ。
  const sending = useRef(false);

  const fieldId = (path: keyof EventDraft) => `${id}-${path}`;
  const invalid = (path: keyof EventDraft) =>
    invalidProps(fieldId(path), errors[path]);
  const errorOf = (path: keyof EventDraft) => (
    <FieldError id={fieldId(path)} error={errors[path]} />
  );

  // 直した項目と、それに合わせて変わる項目の理由を消す。
  const change = (
    update: (current: EventFormValues) => EventFormValues,
    ...paths: (keyof EventDraft)[]
  ) => {
    setValues(update);
    setErrors((current) => {
      const rest = { ...current };
      for (const path of paths) delete rest[path];
      return rest;
    });
  };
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

  const showErrors = (next: EventFormErrors) => {
    flushSync(() => setErrors(next));
    const first = formRef.current?.querySelector<HTMLElement>(
      "[aria-invalid=true], [data-invalid]",
    );
    const target = first?.matches("fieldset")
      ? (first.querySelector<HTMLElement>("input:checked") ??
        first.querySelector<HTMLElement>("input"))
      : first;
    target?.focus();
  };

  const endWithFailure = (error?: unknown) => {
    sending.current = false;
    if (!error) return;
    const rejected = Object.fromEntries(
      (error instanceof ApiError ? error.fields : [])
        // 今の画面に入力欄がない項目は、まとめて伝える。
        .filter(
          ({ path }) =>
            path === "memberId" || formRef.current?.elements.namedItem(path),
        )
        .map(({ path, message }) => [path, message]),
    );
    if (Object.keys(rejected).length > 0) showErrors(rejected);
    else setFailed(true);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (sending.current) return;
    setFailed(false);
    const checked = checkValues(values);
    const until = formRef.current?.elements.namedItem("recurrenceUntil");
    // 途中まで入れた日付も空になる。「終わりなし」とは区別する。
    const incomplete =
      until instanceof HTMLInputElement && until.validity.badInput;
    if (checked.errors || incomplete) {
      showErrors({
        ...checked.errors,
        ...(incomplete && {
          recurrenceUntil: "繰り返しの終了日を正しく入力してください",
        }),
      });
      return;
    }
    setErrors({});
    sending.current = true;
    onSave(checked.draft, endWithFailure);
  };

  return (
    <Screen className="px-5 pt-1">
      {/* ブラウザの吹き出しではなく、項目の近くに理由を出す。 */}
      <form ref={formRef} noValidate onSubmit={submit}>
        <SubHeader
          title={title}
          leading={
            <button
              type="button"
              onClick={onCancel}
              className="min-h-11 cursor-pointer text-sm text-sub"
            >
              キャンセル
            </button>
          }
          action={
            // disabledにするとフォーカスが外れる。二重の送信はsubmitで防ぐ。
            <button
              ref={saveButtonRef}
              type="submit"
              aria-disabled={saving || undefined}
              className={headerActionClass}
            >
              保存
            </button>
          }
        />
        {failed && (
          <p role="alert" className="mt-2 text-sm text-danger">
            保存できませんでした。もう一度お試しください
          </p>
        )}
        <div className="mt-1.5">
          <TextField
            label="予定名"
            name="title"
            autoComplete="off"
            value={values.title}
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
            onChange={(allDay) => changePeriod((v) => ({ ...v, allDay }))}
          />
        </FormRow>
        <FormRow
          label="開始"
          errors={
            <>
              {errorOf("startDate")}
              {errorOf("startTime")}
            </>
          }
        >
          <div className="flex min-w-0 flex-wrap justify-end gap-x-2">
            <input
              type="date"
              name="startDate"
              aria-label="開始日"
              min={MIN_DATE}
              max={MAX_DATE}
              value={values.startDate}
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
          errors={
            <>
              {errorOf("endDate")}
              {errorOf("endTime")}
            </>
          }
        >
          <div className="flex min-w-0 flex-wrap justify-end gap-x-2">
            <input
              type="date"
              name="endDate"
              aria-label="終了日"
              min={MIN_DATE}
              max={MAX_DATE}
              value={values.endDate}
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
          group={group}
          value={values.memberId}
          error={errors.memberId}
          onChange={(memberId) =>
            change((v) => ({ ...v, memberId }), "memberId")
          }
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
            <svg
              aria-hidden="true"
              viewBox="0 0 5 10"
              className="pointer-events-none absolute inset-y-0 right-0.5 my-auto h-2.5 w-[5px] overflow-visible fill-none stroke-faint stroke-2 [stroke-linecap:round] [stroke-linejoin:round]"
            >
              <path d="M0 0L5 5L0 10" />
            </svg>
          </div>
        </FormRow>
        {values.recurrence !== "none" && (
          <FormRow
            label="繰り返しの終了日"
            htmlFor={fieldId("recurrenceUntil")}
            errors={errorOf("recurrenceUntil")}
          >
            <input
              type="date"
              id={fieldId("recurrenceUntil")}
              name="recurrenceUntil"
              min={MIN_DATE}
              max={MAX_DATE}
              value={values.recurrenceUntil}
              onChange={({ target }) =>
                change(
                  (v) => ({ ...v, recurrenceUntil: target.value }),
                  "recurrenceUntil",
                )
              }
              className={cn(pickerClass, "min-w-[7rem]")}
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
            onChange={({ target }) =>
              change((v) => ({ ...v, location: target.value }), "location")
            }
            className={cn(inputClass, "flex-1")}
            {...invalid("location")}
          />
        </FormRow>
        <FormRow
          label="メモ"
          htmlFor={fieldId("note")}
          errors={errorOf("note")}
        >
          <textarea
            id={fieldId("note")}
            name="note"
            placeholder="入力する"
            // 中身に合わせて高さを変えられないブラウザでも、改行した分は見せる。
            rows={Math.min(values.note.split("\n").length, 10)}
            value={values.note}
            onChange={({ target }) =>
              change((v) => ({ ...v, note: target.value }), "note")
            }
            className={cn(
              inputClass,
              "field-sizing-content max-h-80 flex-1 resize-none py-2.5 wrap-anywhere",
              values.note.includes("\n") && "text-left",
            )}
            {...invalid("note")}
          />
        </FormRow>
      </form>
    </Screen>
  );
}
