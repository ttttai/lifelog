import { type Group, groupSchema, type MeResponse } from "@lifelog/contract";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type LinkProps, useNavigate } from "@tanstack/react-router";
import { type FormEvent, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { z } from "zod";
import { Screen } from "../../components/screen";
import { TextField } from "../../components/text-field";
import { ApiError, requestJson } from "../../lib/api-client";
import { ME_QUERY_KEY } from "../../lib/query-client";
import { useShowSavedNotice } from "./saved-notice";
import { SubHeader } from "./sub-header";

// 名前を1つだけ変える画面。保存できたら親の画面に戻る。
export function NameFormScreen<Body extends Record<string, string>>({
  title,
  note,
  field,
  initialValue,
  path,
  schema,
  parentPath,
}: {
  title: string;
  note?: string;
  field: keyof Body & string;
  initialValue: string;
  path: string;
  schema: z.ZodType<Body>;
  parentPath: NonNullable<LinkProps["to"]>;
}) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const showSavedNotice = useShowSavedNotice();
  const [value, setValue] = useState(initialValue);
  const [error, setError] = useState<string>();
  const inputRef = useRef<HTMLInputElement>(null);

  const showError = (message: string) => {
    flushSync(() => setError(message));
    inputRef.current?.focus();
  };

  const save = useMutation({
    mutationFn: (body: Body) =>
      requestJson(path, { method: "PATCH", body, schema: groupSchema }),
    onSuccess: async (group: Group) => {
      // 実行中の読み直しが、変える前の内容で上書きしないようにする。
      await queryClient.cancelQueries({ queryKey: ME_QUERY_KEY });
      queryClient.setQueryData<MeResponse>(
        ME_QUERY_KEY,
        (me) => me && { ...me, group },
      );
      // 続けて保存すると応答の順が入れ替わることがあるので、最後に読み直してそろえる。
      void queryClient.invalidateQueries({ queryKey: ME_QUERY_KEY });
    },
    onError: (failure) => {
      if (!(failure instanceof ApiError)) return;
      const rejected = failure.fields.find((item) => item.path === field);
      if (rejected) showError(rejected.message);
    },
  });
  // 入力欄の理由として出せない失敗は、まとめて伝える。
  const failed =
    save.isError &&
    !(
      save.error instanceof ApiError &&
      save.error.fields.some((item) => item.path === field)
    );

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (save.isPending) return;
    save.reset();
    const parsed = schema.safeParse({ [field]: value });
    if (!parsed.success) {
      showError(parsed.error.issues[0]?.message ?? "");
      return;
    }
    setError(undefined);
    // ここに書いた処理は、先に画面を離れていれば呼ばれない。
    save.mutate(parsed.data, {
      onSuccess: () => {
        showSavedNotice(parentPath);
        // 戻る操作で入力の画面が開き直らないように、置き換える。
        navigate({ to: parentPath, replace: true });
      },
    });
  };

  return (
    <Screen className="px-5 pt-1">
      <form onSubmit={submit}>
        <SubHeader
          title={title}
          backTo={parentPath}
          action={
            // disabledにするとフォーカスが外れる。二重の送信はsubmitで防ぐ。
            <button
              type="submit"
              aria-disabled={save.isPending || undefined}
              className="min-h-11 cursor-pointer text-right text-sm font-bold text-link aria-disabled:cursor-default aria-disabled:opacity-50"
            >
              保存
            </button>
          }
        />
        <div className="mt-2">
          <TextField
            ref={inputRef}
            label={title}
            note={note}
            name={field}
            autoComplete="off"
            value={value}
            error={error}
            onChange={(event) => {
              setValue(event.target.value);
              setError(undefined);
            }}
          />
        </div>
        {failed && (
          <p role="alert" className="mt-3 text-sm text-danger">
            保存できませんでした。もう一度お試しください
          </p>
        )}
      </form>
    </Screen>
  );
}
