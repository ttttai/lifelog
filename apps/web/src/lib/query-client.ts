import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import { ApiError } from "./api-client";

export const ME_QUERY_KEY = ["me"];

export const isUnauthenticated = (error: unknown) =>
  error instanceof ApiError && error.status === 401;

export function createQueryClient() {
  // ログインが切れていたら自分の情報を取り直し、ログイン画面に切り替える。
  const checkSession = (error: unknown) => {
    if (isUnauthenticated(error)) {
      client.invalidateQueries({ queryKey: ME_QUERY_KEY });
    }
  };
  const client: QueryClient = new QueryClient({
    queryCache: new QueryCache({
      onError: (error, query) => {
        // 自分の情報の401で取り直すと、繰り返しになる。
        if (query.queryKey[0] !== ME_QUERY_KEY[0]) checkSession(error);
      },
    }),
    mutationCache: new MutationCache({ onError: checkSession }),
    defaultOptions: {
      queries: {
        // 既定ではオフラインの間リクエストが保留され、読み込み中のままになる。
        networkMode: "always",
        retry: (failureCount, error) =>
          !isUnauthenticated(error) && failureCount < 3,
        // 失敗してデータがないものを取り直すと、表示が読み込み中に戻ってしまう。
        refetchOnWindowFocus: ({ state }) =>
          state.status !== "error" || state.data !== undefined,
      },
      mutations: { networkMode: "always" },
    },
  });
  return client;
}

// ログインする人が変わるときに呼ぶ。前の人のデータを消して、自分の情報を取り直す。
export function restartSession(client: QueryClient) {
  client.getMutationCache().clear();
  client.removeQueries({
    predicate: (query) => query.queryKey[0] !== ME_QUERY_KEY[0],
  });
  return client.resetQueries({ queryKey: ME_QUERY_KEY });
}
