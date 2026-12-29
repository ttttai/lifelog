import { useMutation } from "@tanstack/react-query";
import { z } from "zod";
import { requestJson } from "../../lib/api-client";
import { useSession } from "../../lib/session";

export function useLogout() {
  const { renew } = useSession();
  return useMutation({
    mutationFn: () =>
      requestJson("/api/local-login", {
        method: "DELETE",
        schema: z.undefined(),
      }),
    onSuccess: renew,
  });
}
