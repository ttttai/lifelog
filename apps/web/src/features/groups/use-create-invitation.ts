import { createInvitationResponseSchema } from "@lifelog/contract";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ApiError, requestJson } from "../../lib/api-client";
import { ME_QUERY_KEY } from "../../lib/query-client";
import { GROUP_FULL_MESSAGE } from "./group-full-message";

// tokenは発行したこのときしか返らないので、結果はこの呼び出しが持つ。
export function useCreateInvitation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (groupId: string) =>
      requestJson(`/api/groups/${groupId}/invitations`, {
        method: "POST",
        body: {},
        schema: createInvitationResponseSchema,
      }),
    onError: (error) => {
      // 相手が参加済みなので、メンバーを読み直す。
      if (error instanceof ApiError && error.code === "group_full") {
        return queryClient.invalidateQueries({ queryKey: ME_QUERY_KEY });
      }
    },
  });
}

export function createInvitationErrorMessage(error: Error) {
  return error instanceof ApiError && error.code === "group_full"
    ? GROUP_FULL_MESSAGE
    : "招待リンクを作れませんでした。もう一度お試しください";
}
