import { meResponseSchema } from "@lifelog/contract";
import { useQuery } from "@tanstack/react-query";
import { requestJson } from "../../lib/api-client";
import { ME_QUERY_KEY } from "../../lib/query-client";

export function useMe() {
  return useQuery({
    queryKey: ME_QUERY_KEY,
    queryFn: () => requestJson("/api/me", { schema: meResponseSchema }),
    // 401はログインしていないという答え。つながらないこともすぐ伝える。
    retry: false,
  });
}
