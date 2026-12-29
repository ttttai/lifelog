import { useLocation, useNavigate, useRouter } from "@tanstack/react-router";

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

  return {
    /** 開いている画面。なければ、フォームだけが出ている。 */
    name,
    open(next: SheetName) {
      const sheet = current();
      if (sheet?.name === next) return;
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
      if (current()) router.history.back();
    },
    /** フォームまで戻る。 */
    close() {
      const sheet = current();
      if (sheet) router.history.go(-sheet.depth);
    },
  };
}
