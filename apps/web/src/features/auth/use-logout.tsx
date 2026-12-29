import { useMutation, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { requestJson } from "../../lib/api-client";
import { restartSession } from "../../lib/query-client";

export function useLogout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      requestJson("/api/local-login", {
        method: "DELETE",
        schema: z.undefined(),
      }),
    onSuccess: () => restartSession(queryClient),
  });
}
