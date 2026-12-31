import { type FormEvent, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { ApiError } from "../lib/api-client";
import type { DraftErrors, FieldOf, ParsedDraft } from "../lib/parse-draft";
import { FieldError, invalidProps } from "./form-row";

/** 保存する。失敗したらonErrorを呼ぶ。理由を別に伝えるときは、errorを省略する。 */
export type SaveDraft<Draft> = (
  draft: Draft,
  onError: (error?: unknown) => void,
) => void;

/** 省略できる日付が途中までしか入っていないか。値は空になるので、入れていないときと区別する。 */
export function isIncompleteDate(form: HTMLFormElement, name: string) {
  const input = form.elements.namedItem(name);
  return input instanceof HTMLInputElement && input.validity.badInput;
}

// 編集の画面では、先にダイアログで伝えるので、ここに来るのは追加のときだけ。
const failureMessage = (error: unknown) =>
  error instanceof ApiError && error.code === "version_conflict"
    ? "この記録は、もう保存されていて、いまの入力とは内容が違います。キャンセルして、保存された内容を確かめてください"
    : "保存できませんでした。もう一度お試しください";

type Options<Values, Draft> = {
  id: string;
  initialValues: Values;
  /** 開いたときから出しておく理由。 */
  initialErrors?: DraftErrors<Draft>;
  parse: (values: Values, form: HTMLFormElement) => ParsedDraft<Draft>;
  onSave: SaveDraft<Draft>;
};

/** 予定、Todo、カテゴリ、支出と収入のフォームに共通の、入力と、項目ごとの理由と、保存。 */
export function useDraftForm<Values, Draft extends object>({
  id,
  initialValues,
  initialErrors = {},
  parse,
  onSave,
}: Options<Values, Draft>) {
  type Path = FieldOf<Draft> & string;
  const formRef = useRef<HTMLFormElement>(null);
  const [values, setValues] = useState(initialValues);
  const [errors, setErrors] = useState(initialErrors);
  const [failure, setFailure] = useState<string>();
  // 保存中かどうかは描き直すまで伝わらないので、その前に続けて押された分はここで防ぐ。
  const sending = useRef(false);
  const [saving, setSaving] = useState(false);

  const fieldId = (path: Path) => `${id}-${path}`;

  // 直した項目と、それに合わせて変わる項目の理由を消す。
  const change = (update: (current: Values) => Values, ...paths: Path[]) => {
    // 送った後に変えた分は、保存されずに消えてしまう。
    if (sending.current) return;
    setValues(update);
    setErrors((current) => {
      const rest = { ...current };
      for (const path of paths) delete rest[path];
      return rest;
    });
  };

  const showErrors = (next: DraftErrors<Draft>) => {
    flushSync(() => setErrors(next));
    const first = formRef.current?.querySelector<HTMLElement>(
      "[aria-invalid=true], [data-invalid]",
    );
    const target = first?.matches("fieldset")
      ? (first.querySelector<HTMLElement>("input:checked") ??
        // 選べるものを読み込めていなければ、ほかの選び方のボタンに移る。
        first.querySelector<HTMLElement>("input, button"))
      : first;
    target?.focus();
  };

  const endWithFailure = (error?: unknown) => {
    sending.current = false;
    setSaving(false);
    if (!error) return;
    const rejected = Object.fromEntries(
      (error instanceof ApiError ? error.fields : [])
        // 今の画面に入力欄がない項目は、まとめて伝える。
        .filter(
          ({ path }) =>
            path === "memberId" || formRef.current?.elements.namedItem(path),
        )
        .map(({ path, message }) => [path, message]),
    ) as DraftErrors<Draft>;
    if (Object.keys(rejected).length > 0) showErrors(rejected);
    else setFailure(failureMessage(error));
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (sending.current) return;
    setFailure(undefined);
    const parsed = parse(values, event.currentTarget);
    if (!("draft" in parsed)) {
      showErrors(parsed.errors);
      return;
    }
    setErrors({});
    sending.current = true;
    setSaving(true);
    onSave(parsed.draft, endWithFailure);
  };

  return {
    values,
    errors,
    /** 保存を待つ間は変えられない。disabledにするとフォーカスが外れる。 */
    readOnly: saving,
    change,
    fieldId,
    /** 入力欄に付ける属性。 */
    invalid: (path: Path) => invalidProps(fieldId(path), errors[path]),
    /** 入力欄の下に出す理由。 */
    errorOf: (path: Path) => (
      <FieldError id={fieldId(path)} error={errors[path]} />
    ),
    // ブラウザの吹き出しではなく、項目の近くに理由を出す。
    formProps: { id, ref: formRef, noValidate: true, onSubmit: submit },
    /** フォームの一番上に出す、項目によらない失敗。 */
    failure: failure && (
      <p role="alert" className="mt-2 text-sm text-danger">
        {failure}
      </p>
    ),
  };
}
