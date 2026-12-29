import { useLocation } from "@tanstack/react-router";
import { createContext, type ReactNode, useContext, useState } from "react";

// 保存した内容が出る画面のパスを渡す。
type ShowSavedNotice = (path: string) => void;

const SavedNoticeContext = createContext<ShowSavedNotice | null>(null);

// ルーターの履歴の状態は再読み込みしても残るので、画面の状態に持つ。
export function SavedNoticeProvider({ children }: { children: ReactNode }) {
  const pathname = useLocation({ select: (location) => location.pathname });
  const [notice, setNotice] = useState<{ path: string; arrived: boolean }>();
  const here = notice?.path === pathname;
  // 戻る、進むやメニューなど、どの方法で離れても消すように、描画中に合わせる。
  // 表示先に着く前（入力の画面にいる間）は残す。
  if (notice && here !== notice.arrived) {
    setNotice(here ? { ...notice, arrived: true } : undefined);
  }

  return (
    <SavedNoticeContext value={(path) => setNotice({ path, arrived: false })}>
      {children}
      {/* 枠と中身を一緒に足すと読み上げられないことがあるので、枠は置いたままにする。 */}
      <div
        role="status"
        className="pointer-events-none fixed inset-x-0 bottom-[calc(max(var(--bottom-menu,0px),env(safe-area-inset-bottom))+16px)] flex justify-center"
      >
        {here && (
          <span
            className="animate-notice rounded-full bg-ink px-4 py-2 text-sm text-white"
            onAnimationEnd={() => setNotice(undefined)}
          >
            保存しました
          </span>
        )}
      </div>
    </SavedNoticeContext>
  );
}

export function useShowSavedNotice() {
  const show = useContext(SavedNoticeContext);
  if (!show) {
    throw new Error("SavedNoticeProviderがありません");
  }
  return show;
}
