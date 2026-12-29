import { type QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createContext, type ReactNode, useContext, useState } from "react";
import type { AddDraft } from "./add-draft";
import { createQueryClient } from "./query-client";

type Session = {
  key: number;
  client: QueryClient;
  userId?: string;
  addDrafts: Map<string, Partial<AddDraft>>;
};

type SessionControl = {
  // 今のキャッシュと画面の状態を捨てて、作り直す。
  renew: () => void;
  // このセッションで最初に見た利用者と違えば、作り直してfalseを返す。
  acceptUser: (userId: string) => boolean;
  /** ページを開いてから、ログインやログアウトで作り直したか。 */
  isRenewed: boolean;
  /**
   * 追加の画面で入力したもの。履歴に入れると、ログアウトした後も端末に残るので、ここに置いて、
   * 履歴にはキーだけを入れる。作り直すか、ページを読み込み直すと消える。
   */
  addDrafts: Map<string, Partial<AddDraft>>;
};

const SessionContext = createContext<SessionControl | null>(null);

const createSession = (key: number): Session => ({
  key,
  client: createQueryClient(),
  addDrafts: new Map(),
});

// QueryClientを利用者ごとに分ける。消すだけでは、実行中の通信の結果が後から
// 書き込まれる。捨てたQueryClientに書かれても、画面には出ない。
export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState(() => createSession(0));

  // 捨てたセッションから遅れて呼ばれても、今のセッションは作り直さない。
  const renew = () => {
    // 前の変更の答えを待っている分を、次の人のログインで送らないようにする。
    session.client.getMutationCache().clear();
    setSession((current) =>
      current === session ? createSession(current.key + 1) : current,
    );
  };
  const acceptUser = (userId: string) => {
    session.userId ??= userId;
    if (session.userId === userId) return true;
    renew();
    return false;
  };

  return (
    <SessionContext
      value={{
        renew,
        acceptUser,
        isRenewed: session.key > 0,
        addDrafts: session.addDrafts,
      }}
    >
      <QueryClientProvider key={session.key} client={session.client}>
        {children}
      </QueryClientProvider>
    </SessionContext>
  );
}

export function useSession() {
  const session = useContext(SessionContext);
  if (!session) {
    throw new Error("SessionProviderがありません");
  }
  return session;
}
