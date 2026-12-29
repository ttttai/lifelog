import {
  acceptInvitationRequestSchema,
  type Group,
  groupSchema,
  type MeResponse,
  type PreviewInvitationResponse,
  previewInvitationResponseSchema,
} from "@lifelog/contract";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { type FormEvent, type ReactNode, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { LoadError } from "../../components/load-error";
import { Loading } from "../../components/loading";
import { Screen } from "../../components/screen";
import { TextField } from "../../components/text-field";
import { Button } from "../../components/ui/button";
import { ApiError, requestJson } from "../../lib/api-client";
import { ME_QUERY_KEY } from "../../lib/query-client";
import { InvitationRefusal, refusalOf } from "./invitation-refusal";

// 参加できたのに応答が届かなかったときに起こる失敗。
const mayHaveJoined = (error: unknown) =>
  error instanceof ApiError &&
  (!error.code ||
    error.code === "invitation_used" ||
    error.code === "already_in_group");

// 参加する前は所属がないので、招待した人のいる同じ名前のグループなら、この招待で入っている。
const isInvitedGroup = (
  group: Group,
  { groupName, inviterName }: PreviewInvitationResponse,
) =>
  group.name === groupName &&
  group.members.some(
    (member) =>
      member.id !== group.myMemberId && member.displayName === inviterName,
  );

function useAcceptInvitation(
  invitation: PreviewInvitationResponse | undefined,
  onError: (error: Error) => void,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: { token: string; displayName: string }) => {
      try {
        return await requestJson("/api/invitations/accept", {
          method: "POST",
          body,
          schema: groupSchema,
        });
      } catch (error) {
        if (!mayHaveJoined(error)) throw error;
        // 理由を出す前に確かめて、参加できていれば成功と同じに扱う。
        await queryClient.refetchQueries({ queryKey: ME_QUERY_KEY });
        const group = queryClient.getQueryData<MeResponse>(ME_QUERY_KEY)?.group;
        if (group && invitation && isInvitedGroup(group, invitation)) {
          return group;
        }
        throw error;
      }
    },
    onError,
  });
}

export function InvitationScreen({
  token,
  hasGroup,
  logout,
}: {
  token: string;
  hasGroup: boolean;
  logout: ReactNode;
}) {
  const queryClient = useQueryClient();
  // 断られたときは、別の画面で参加が済んでいることがあるので、所属を読み直す。
  const reloadIfRefused = (error: unknown) => {
    if (refusalOf(error)) {
      queryClient.invalidateQueries({ queryKey: ME_QUERY_KEY });
    }
  };

  const preview = useQuery({
    queryKey: ["invitation", token],
    queryFn: async () => {
      try {
        return await requestJson("/api/invitations/preview", {
          method: "POST",
          body: { token },
          schema: previewInvitationResponseSchema,
        });
      } catch (error) {
        reloadIfRefused(error);
        throw error;
      }
    },
    retry: false,
  });
  const accept = useAcceptInvitation(preview.data, reloadIfRefused);

  const refusal = refusalOf(accept.error) ?? refusalOf(preview.error);
  if (refusal) {
    return <InvitationRefusal refusal={refusal} hasGroup={hasGroup} />;
  }
  if (preview.data) {
    return (
      <JoinForm
        token={token}
        invitation={preview.data}
        accept={accept}
        logout={logout}
      />
    );
  }
  if (preview.isPending) return <Loading />;
  return <LoadError onRetry={() => preview.refetch()} />;
}

function JoinForm({
  token,
  invitation,
  accept,
  logout,
}: {
  token: string;
  invitation: PreviewInvitationResponse;
  accept: ReturnType<typeof useAcceptInvitation>;
  logout: ReactNode;
}) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [displayName, setDisplayName] = useState("");
  const [error, setError] = useState<string>();
  const inputRef = useRef<HTMLInputElement>(null);

  const showError = (message: string) => {
    flushSync(() => setError(message));
    inputRef.current?.focus();
  };
  const rejectedField = (failure: unknown) =>
    failure instanceof ApiError
      ? failure.fields.find((item) => item.path === "displayName")
      : undefined;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (accept.isPending) return;
    accept.reset();
    const parsed = acceptInvitationRequestSchema.safeParse({
      token,
      displayName,
    });
    if (!parsed.success) {
      showError(parsed.error.issues[0]?.message ?? "");
      return;
    }
    setError(undefined);
    accept.mutate(parsed.data, {
      onSuccess: async (group) => {
        // 実行中の読み直しが、参加する前の内容で上書きしないようにする。
        await queryClient.cancelQueries({ queryKey: ME_QUERY_KEY });
        queryClient.setQueryData<MeResponse>(
          ME_QUERY_KEY,
          (me) => me && { ...me, group },
        );
        navigate({ to: "/", replace: true });
      },
      onError: (failure) => {
        const rejected = rejectedField(failure);
        if (rejected) showError(rejected.message);
      },
    });
  };

  return (
    <Screen className="pt-10 md:pt-24">
      <h1 className="text-[22px] font-bold wrap-anywhere">
        「{invitation.groupName}」に参加
      </h1>
      <p className="mt-1 text-[13px] text-sub wrap-anywhere">
        {invitation.inviterName}さんから招待されています
      </p>
      <form className="mt-8 flex flex-1 flex-col" onSubmit={submit}>
        <TextField
          ref={inputRef}
          label="あなたの表示名"
          note="カレンダーの切り替えに出る名前です"
          autoComplete="nickname"
          name="displayName"
          value={displayName}
          error={error}
          onChange={(event) => {
            setDisplayName(event.target.value);
            setError(undefined);
          }}
        />
        <div className="mt-auto pt-8 md:mt-0">
          {accept.isError && !rejectedField(accept.error) && (
            <p role="alert" className="mb-3 text-sm text-danger">
              参加できませんでした。もう一度お試しください
            </p>
          )}
          {/* disabledにするとフォーカスが外れる。二重の送信はsubmitで防ぐ。 */}
          <Button type="submit" aria-disabled={accept.isPending || undefined}>
            参加する
          </Button>
          <div className="mt-2 text-center">{logout}</div>
        </div>
      </form>
    </Screen>
  );
}
