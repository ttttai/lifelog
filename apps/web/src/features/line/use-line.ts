import {
  type LineReportKind,
  type LineStatusResponse,
  lineCodeResponseSchema,
  lineStatusResponseSchema,
  sendLineReportResponseSchema,
} from "@lifelog/contract";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { requestJson } from "../../lib/api-client";

// 合言葉をLINEに送った後、つながったことがすぐに出るようにする。
const WAITING_INTERVAL_MS = 3000;

const lineKey = (groupId: string) => ["groups", groupId, "line"];

export const useLineStatus = (
  groupId: string,
  { waitingUntil }: { waitingUntil?: string } = {},
) =>
  useQuery({
    queryKey: lineKey(groupId),
    queryFn: () =>
      requestJson(`/api/groups/${groupId}/line`, {
        schema: lineStatusResponseSchema,
      }),
    // 合言葉の期限が切れたら、つながることはないので止める。
    refetchInterval: () =>
      waitingUntil && Date.now() < Date.parse(waitingUntil)
        ? WAITING_INTERVAL_MS
        : false,
  });

export const useIssueLineCode = (groupId: string) =>
  useMutation({
    mutationFn: () =>
      requestJson(`/api/groups/${groupId}/line/code`, {
        method: "POST",
        body: {},
        schema: lineCodeResponseSchema,
      }),
  });

export function useSendLineReport(groupId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (kind: LineReportKind) =>
      requestJson(`/api/groups/${groupId}/line/reports`, {
        method: "POST",
        body: { kind },
        schema: sendLineReportResponseSchema,
      }),
    // LINEの側で外されていることがある。
    onError: () =>
      queryClient.invalidateQueries({ queryKey: lineKey(groupId) }),
  });
}

export function useDisconnectLine(groupId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      requestJson(`/api/groups/${groupId}/line`, {
        method: "DELETE",
        schema: z.undefined(),
      }),
    // 取り直しに失敗しても画面が替わるように、手元の状態を書き換える。
    onSuccess: async () => {
      await queryClient.cancelQueries({ queryKey: lineKey(groupId) });
      queryClient.setQueryData<LineStatusResponse>(lineKey(groupId), {
        status: "disconnected",
      });
    },
  });
}
