import {
  type Mutation,
  MutationCache,
  type Query,
  QueryCache,
  QueryClient,
  type UseQueryResult,
} from "@tanstack/react-query";
import { ApiError } from "./api-client";

export const ME_QUERY_KEY = ["me"];

export const isUnauthenticated = (error: unknown) =>
  error instanceof ApiError && error.status === 401;

/** グループから外れていれば、自分の情報を読み直して画面を切り替える。 */
export const checkGroup = (client: QueryClient) =>
  void client.invalidateQueries({ queryKey: ME_QUERY_KEY });

/** 読み込めなかったか。試し直している間も、押したボタンが消えないようにtrueのままにする。
    画面を開く前の、先読みの失敗は数えない。 */
export const hasFailed = (
  query: Pick<UseQueryResult, "isError" | "isPending" | "isFetchedAfterMount">,
) => query.isError || (query.isPending && query.isFetchedAfterMount);

/** まとめて読み直す。1つでも読めなければ、isErrorはtrue。 */
export async function refetchAll(queries: Pick<UseQueryResult, "refetch">[]) {
  const results = await Promise.all(queries.map(({ refetch }) => refetch()));
  return { isError: results.some(({ isError }) => isError) };
}

export function createQueryClient() {
  // ログインが切れていたら自分の情報を取り直し、ログイン画面に切り替える。
  const checkSession = (error: unknown) => {
    if (isUnauthenticated(error)) {
      client.invalidateQueries({ queryKey: ME_QUERY_KEY });
    }
  };
  let expired = false;
  // 失敗したものと、切れていたときに始まって、これから失敗するかもしれないもの。
  const reloadUnread = async () => {
    const unread = new Set(
      client.getQueryCache().findAll({
        type: "active",
        predicate: ({ queryKey, state }) =>
          queryKey[0] !== ME_QUERY_KEY[0] &&
          (state.status === "error" || state.fetchStatus === "fetching"),
      }),
    );
    const isUnread = (query: Query) => unread.has(query);
    // 何も読めていないものは、止めておかないと、読み直しが前の読み込みを待つだけになる。
    await client.cancelQueries({
      predicate: (query) => isUnread(query) && query.state.data === undefined,
    });
    await client.refetchQueries({ predicate: isUnread });
  };
  // セッションを作り直した後に答えが届いても、続きの処理（移動や次の送信）をしないように、
  // 終わらないままにする。
  const settle = (mutation: Mutation<unknown, unknown, unknown>) =>
    client
      .getMutationCache()
      .getAll()
      .includes(mutation as Mutation)
      ? undefined
      : new Promise<never>(() => {});
  const client: QueryClient = new QueryClient({
    queryCache: new QueryCache({
      onError: (error, query) => {
        // 自分の情報の401で取り直すと、繰り返しになる。
        if (query.queryKey[0] !== ME_QUERY_KEY[0]) checkSession(error);
        else if (isUnauthenticated(error)) expired = true;
      },
      onSuccess: (_, query) => {
        if (query.queryKey[0] !== ME_QUERY_KEY[0] || !expired) return;
        // 同じ人がログインし直したので、切れている間に失敗したものを読み直す。
        // 切れていないときにも読み直すと、401を返し続けるものがあれば止まらなくなる。
        expired = false;
        void reloadUnread();
      },
    }),
    mutationCache: new MutationCache({
      onSuccess: (_data, _variables, _result, mutation) => settle(mutation),
      onError: (error, _variables, _result, mutation) => {
        checkSession(error);
        return settle(mutation);
      },
    }),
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
