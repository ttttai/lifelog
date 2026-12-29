import { useRouterState } from "@tanstack/react-router";
import { createContext, type ReactNode, useContext, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "../lib/cn";

type SavedNoticeControl = {
  /** pathは、知らせを出す画面のパス。そこに着くまでは出さない。 */
  show: (path: string, message?: string) => void;
  /** 知らせを出す場所のrefに渡す。 */
  slotRef: (element: HTMLElement | null) => (() => void) | undefined;
};

const SavedNoticeContext = createContext<SavedNoticeControl | null>(null);

type Notice = {
  path: string;
  message: string;
  /** 最後に見たパス。省略すると、まだ見ていない。 */
  seenAt?: string;
};

// ルーターの履歴の状態は再読み込みしても残るので、画面の状態に持つ。
export function SavedNoticeProvider({ children }: { children: ReactNode }) {
  // URLが変わってから画面が入れ替わるまでの間に、前の画面の上に出さないように、入れ替わった
  // 後の場所を見る。
  const pathname = useRouterState({
    select: ({ resolvedLocation }) => resolvedLocation?.pathname,
  });
  const [notice, setNotice] = useState<Notice>();
  // 1日の詳細を開いている間は、カレンダーのものと2つある。後から置いた、手前のものに出す。
  const [slots, setSlots] = useState<HTMLElement[]>([]);
  const slot = slots.at(-1);
  const [control] = useState<SavedNoticeControl>(() => ({
    show: (path, message = "保存しました") => setNotice({ path, message }),
    slotRef: (element) => {
      if (!element) return;
      setSlots((current) => [...current, element]);
      return () =>
        setSlots((current) => current.filter((each) => each !== element));
    },
  }));
  // 戻る、進むやメニューなど、どの方法で離れても消すように、描画中に合わせる。
  // 出す画面に着く前（入力の画面にいる間）は残し、ほかの画面に移ったら消す。
  if (notice && notice.seenAt !== pathname) {
    const keeps = notice.seenAt === undefined || pathname === notice.path;
    setNotice(keeps ? { ...notice, seenAt: pathname } : undefined);
  }
  const message = notice && notice.path === pathname && notice.message;
  const card = message && (
    // 読み上げは、下の枠に任せる。
    <span
      aria-hidden="true"
      className="animate-notice max-w-[380px] rounded-[18px] bg-ink px-4 py-2 text-center text-sm text-white wrap-anywhere"
      onAnimationEnd={() => setNotice(undefined)}
    >
      {message}
    </span>
  );

  return (
    <SavedNoticeContext value={control}>
      {children}
      {slot ? (
        createPortal(card, slot)
      ) : (
        <div className="pointer-events-none fixed inset-x-3 bottom-[calc(max(var(--bottom-menu,0px),env(safe-area-inset-bottom))+16px)] flex justify-center">
          {card}
        </div>
      )}
      {/* 枠と中身を一緒に足すと読み上げられないことがあるので、枠は置いたままにする。
          aria-liveがあると、シートを開いている間も、読み上げの対象から外れない。 */}
      <div role="status" aria-live="polite" className="sr-only">
        {message}
      </div>
    </SavedNoticeContext>
  );
}

function useSavedNotice() {
  const control = useContext(SavedNoticeContext);
  if (!control) {
    throw new Error("SavedNoticeProviderがありません");
  }
  return control;
}

/** 保存できたことを、移った先の画面で知らせる。messageを省略すると「保存しました」。 */
export const useShowSavedNotice = () => useSavedNotice().show;

/**
 * 画面の下に重ねて出す知らせを、上から順に並べる。保存の知らせも、ほかのものと重ならない
 * ように、ここに出る。知らせのない所を押すと、下にあるものに届く。
 */
export function NoticeStack({
  className,
  ref,
  children,
}: {
  className?: string;
  ref?: (element: HTMLDivElement | null) => (() => void) | undefined;
  children?: ReactNode;
}) {
  const { slotRef } = useSavedNotice();
  return (
    <div
      ref={ref}
      className={cn(
        "pointer-events-none flex flex-col gap-2 *:pointer-events-auto",
        className,
      )}
    >
      <div
        ref={slotRef}
        className="pointer-events-none! flex justify-center empty:hidden"
      />
      {children}
    </div>
  );
}
