import { useLocation, useNavigate, useRouter } from "@tanstack/react-router";
import { useRef } from "react";

type SheetName = "event" | "category" | "newCategory";

declare module "@tanstack/react-router" {
  interface HistoryState {
    /** フォームの上に開いた選ぶ画面。depthだけ戻ると、閉じたフォームになる。 */
    formSheet?: { name: SheetName; depth: number };
  }
}

/** フォームの上の選ぶ画面を開け閉めする。ブラウザの「戻る」で、1つずつ戻れる。 */
export function useFormSheet() {
  const navigate = useNavigate();
  const router = useRouter();
  const name = useLocation({ select: ({ state }) => state.formSheet?.name });
  // 画面を描き直す前に続けて操作されることがあるので、今の履歴を確かめる。
  const current = () => router.history.location.state.formSheet;
  // 戻るのは後から反映されるので、その間に続けて呼ばれても、余分に戻らないようにする。
  const moving = useRef(false);
  const closesNext = useRef(false);

  const goBack = (count: number) => {
    moving.current = true;
    const stop = router.history.subscribe(() => {
      stop();
      moving.current = false;
      if (!closesNext.current) return;
      closesNext.current = false;
      // 知らせている途中に登録すると、その場で呼ばれてしまう。
      queueMicrotask(close);
    });
    router.history.go(-count);
  };
  /** フォームまで戻る。1つ戻っている途中なら、続けて戻る。 */
  const close = () => {
    if (moving.current) {
      closesNext.current = true;
      return;
    }
    const sheet = current();
    if (sheet) goBack(sheet.depth);
  };

  return {
    /** 開いている画面。なければ、フォームだけが出ている。 */
    name,
    open(next: SheetName) {
      const sheet = current();
      if (moving.current || sheet?.name === next) return;
      navigate({
        to: ".",
        search: true,
        state: (state) => ({
          ...state,
          formSheet: { name: next, depth: (sheet?.depth ?? 0) + 1 },
        }),
      });
    },
    /** 1つ前に戻る。 */
    back() {
      if (!moving.current && current()) goBack(1);
    },
    close,
  };
}
