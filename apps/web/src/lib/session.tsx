import { type QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createContext, type ReactNode, useContext, useState } from "react";
import { createQueryClient } from "./query-client";

type Session = { key: number; client: QueryClient; userId?: string };

type SessionControl = {
  // 今のキャッシュと画面の状態を捨てて、作り直す。
  renew: () => void;
  // このセッションで最初に見た利用者と違えば、作り直してfalseを返す。
  acceptUser: (userId: string) => boolean;
};

const SessionContext = createContext<SessionControl | null>(null);

const createSession = (key: number): Session => ({
  key,
  client: createQueryClient(),
});

// QueryClientを利用者ごとに分ける。消すだけでは、実行中の通信の結果が後から
// 書き込まれる。捨てたQueryClientに書かれても、画面には出ない。
export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState(() => createSession(0));

  // 捨てたセッションから遅れて呼ばれても、今のセッションは作り直さない。
  const renew = () =>
    setSession((current) =>
      current === session ? createSession(current.key + 1) : current,
    );
  const acceptUser = (userId: string) => {
    session.userId ??= userId;
    if (session.userId === userId) return true;
    renew();
    return false;
  };

  return (
    <SessionContext value={{ renew, acceptUser }}>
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
