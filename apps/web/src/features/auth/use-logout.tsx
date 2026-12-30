import { useMutation } from "@tanstack/react-query";
import { z } from "zod";
import { requestJson } from "../../lib/api-client";
import { leavePage } from "../../lib/leave-page";
import { useSession } from "../../lib/session";
import { isAccessLogin } from "./access-login";

export function useLogout() {
  const { renew } = useSession();
  return useMutation({
    mutationFn: async () => {
      try {
        await requestJson("/api/local-login", {
          method: "DELETE",
          schema: z.undefined(),
        });
      } catch (error) {
        if (!isAccessLogin(error)) throw error;
        // Accessのログインを終わらせてから、最初の画面（ログインの画面が出る）に戻る。
        const returnTo = encodeURIComponent(`${window.location.origin}/`);
        leavePage.goTo(`/cdn-cgi/access/logout?returnTo=${returnTo}`);
        return "leaving";
      }
    },
    // ページを離れるまでの間に、前の人の記録を読み直さない。
    onSuccess: (result) => (result === "leaving" ? undefined : renew()),
  });
}
