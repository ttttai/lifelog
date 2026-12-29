import { meResponseSchema } from "@lifelog/contract";
import { useQuery } from "@tanstack/react-query";
import { requestJson } from "../../lib/api-client";
import { ME_QUERY_KEY } from "../../lib/query-client";
import { useSession } from "../../lib/session";

export function useMe() {
  const { acceptUser } = useSession();
  return useQuery({
    queryKey: ME_QUERY_KEY,
    queryFn: async () => {
      const me = await requestJson("/api/me", { schema: meResponseSchema });
      // 別の人の情報は、このセッションのキャッシュに入れない。
      // 解決しないままにして、作り直されるまで表示を変えない。
      return acceptUser(me.user.id) ? me : new Promise<never>(() => {});
    },
    // 401はログインしていないという答え。つながらないこともすぐ伝える。
    retry: false,
  });
}
