import {
  createGroupRequestSchema,
  groupSchema,
  type MeResponse,
} from "@lifelog/contract";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { type FormEvent, type ReactNode, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Screen } from "../../components/screen";
import { TextField } from "../../components/text-field";
import { Button } from "../../components/ui/button";
import { ApiError, requestJson } from "../../lib/api-client";
import { ME_QUERY_KEY } from "../../lib/query-client";
import { useInvitePartner } from "./invite-partner";

type Errors = { displayName?: string; name?: string };

export function OnboardingScreen({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const invitePartner = useInvitePartner();
  const [values, setValues] = useState({ displayName: "", name: "" });
  const [errors, setErrors] = useState<Errors>({});
  const displayNameRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  // 理由を出してから、画面で上にある誤った項目に移る。
  const showErrors = (found: { path: string; message: string }[]) => {
    const next: Errors = Object.fromEntries(
      found.map(({ path, message }) => [path, message]),
    );
    flushSync(() => setErrors(next));
    if (next.displayName) displayNameRef.current?.focus();
    else if (next.name) nameRef.current?.focus();
  };

  const create = useMutation({
    mutationFn: (body: { name: string; displayName: string }) =>
      requestJson("/api/groups", {
        method: "POST",
        body,
        schema: groupSchema,
      }),
    onSuccess: async (group) => {
      // 実行中の読み直しが、作る前の内容で上書きしないようにする。
      await queryClient.cancelQueries({ queryKey: ME_QUERY_KEY });
      // リンクはここで1回だけ作る。画面を開き直しても増えない。
      invitePartner.start(group.id);
      // 所属を入れると先にカレンダーが出るので、招待の画面に移ってから入れる。
      await navigate({ to: "/invite-partner" });
      queryClient.setQueryData<MeResponse>(
        ME_QUERY_KEY,
        (me) => me && { ...me, group },
      );
    },
    onError: (error) => {
      if (!(error instanceof ApiError)) return;
      // 別の画面で作成や参加が済んでいるので、今の所属を読み直す。
      if (error.code === "already_in_group") {
        return queryClient.invalidateQueries({ queryKey: ME_QUERY_KEY });
      }
      showErrors(error.fields);
    },
  });
  const rejected =
    create.error instanceof ApiError && create.error.fields.length > 0;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (create.isPending) return;
    create.reset();
    const parsed = createGroupRequestSchema.safeParse(values);
    if (!parsed.success) {
      showErrors(
        parsed.error.issues.map(({ path, message }) => ({
          path: path.join("."),
          message,
        })),
      );
      return;
    }
    setErrors({});
    create.mutate(parsed.data);
  };

  const field = (key: keyof typeof values) => ({
    name: key,
    value: values[key],
    error: errors[key],
    onChange: (event: { target: { value: string } }) => {
      setValues({ ...values, [key]: event.target.value });
      setErrors({ ...errors, [key]: undefined });
    },
  });

  return (
    <Screen className="pt-10 md:pt-24">
      <h1 className="text-[22px] font-bold">はじめの設定</h1>
      <p className="mt-1 text-[13px] text-sub">あとから設定で変えられます</p>
      <form className="mt-8 flex flex-1 flex-col" onSubmit={submit}>
        <div className="flex flex-col gap-4">
          <TextField
            ref={displayNameRef}
            label="あなたの表示名"
            note="カレンダーの切り替えに出る名前です"
            autoComplete="nickname"
            {...field("displayName")}
          />
          <TextField
            ref={nameRef}
            label="グループ名"
            autoComplete="off"
            {...field("name")}
          />
        </div>
        {/* スマホでは画面の下に、広い画面では入力欄の続きに置く。 */}
        <div className="mt-auto pt-8 md:mt-0">
          {create.isError && !rejected && (
            <p role="alert" className="mb-3 text-sm text-danger">
              グループを作れませんでした。もう一度お試しください
            </p>
          )}
          {/* disabledにするとフォーカスが外れる。二重の送信はsubmitで防ぐ。 */}
          <Button type="submit" aria-disabled={create.isPending || undefined}>
            グループを作る
          </Button>
          <p className="mt-3 text-center text-xs text-sub">
            招待された方は、受け取ったリンクを開いてください
          </p>
          <div className="mt-2 text-center">{children}</div>
        </div>
      </form>
    </Screen>
  );
}
