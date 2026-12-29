import { createContext, type ReactNode, useContext, useState } from "react";

type SavedNoticeControl = {
  // 保存した内容が出る画面のパス。
  savedPath: string | null;
  show: (path: string) => void;
  clear: () => void;
};

const SavedNoticeContext = createContext<SavedNoticeControl | null>(null);

// ルーターの履歴の状態は再読み込みしても残るので、画面の状態に持つ。
export function SavedNoticeProvider({ children }: { children: ReactNode }) {
  const [savedPath, setSavedPath] = useState<string | null>(null);
  return (
    <SavedNoticeContext
      value={{
        savedPath,
        show: setSavedPath,
        clear: () => setSavedPath(null),
      }}
    >
      {children}
    </SavedNoticeContext>
  );
}

export function useSavedNotice() {
  const notice = useContext(SavedNoticeContext);
  if (!notice) {
    throw new Error("SavedNoticeProviderがありません");
  }
  return notice;
}

export function SavedNotice({ path }: { path: string }) {
  const { savedPath, clear } = useSavedNotice();
  return (
    // 中身と一緒に足すと読み上げられないことがあるので、枠は先に置く。
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--bottom-menu,0px)+16px)] flex justify-center"
    >
      {savedPath === path && (
        <span
          className="animate-notice rounded-full bg-ink px-4 py-2 text-sm text-white"
          onAnimationEnd={clear}
        >
          保存しました
        </span>
      )}
    </div>
  );
}
