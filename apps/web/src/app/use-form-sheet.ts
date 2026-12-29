import type { Group } from "@lifelog/contract";
import {
  type HistoryState,
  useLocation,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import { useRef } from "react";

type SheetName = "event" | "category" | "newCategory";

declare module "@tanstack/react-router" {
  interface HistoryState {
    /** フォームの上に開いた選ぶ画面。depthだけ戻ると、閉じたフォームになる。
        openerIdは、開いた人のメンバーのid。 */
    formSheet?: { name: SheetName; depth: number; openerId: string };
  }
}

/** フォームの上の選ぶ画面を開け閉めする。ブラウザの「戻る」で、1つずつ戻れる。 */
export function useFormSheet({ myMemberId }: Group) {
  const navigate = useNavigate();
  const router = useRouter();
  // 履歴は別の人がログインしても残るので、自分が開いたものだけを出す。
  const nameOf = ({ formSheet }: HistoryState) =>
    formSheet?.openerId === myMemberId ? formSheet.name : undefined;
  const name = useLocation({ select: ({ state }) => nameOf(state) });
  // 画面を描き直す前に続けて操作されることがあるので、今の履歴を確かめる。
  const currentState = () => router.history.location.state;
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
    const sheet = currentState().formSheet;
    if (sheet) goBack(sheet.depth);
  };

  return {
    /** 開いている画面。なければ、フォームだけが出ている。 */
    name,
    open(next: SheetName) {
      const state = currentState();
      if (moving.current || nameOf(state) === next) return;
      const depth = (state.formSheet?.depth ?? 0) + 1;
      navigate({
        to: ".",
        search: true,
        state: (state) => ({
          ...state,
          // 下のフォームが覚えている。履歴に残すと、保存した後に「進む」で使ってしまう。
          addIds: undefined,
          formSheet: { name: next, depth, openerId: myMemberId },
        }),
      });
    },
    /** 1つ前に戻る。 */
    back() {
      if (!moving.current && currentState().formSheet) goBack(1);
    },
    close,
  };
}
