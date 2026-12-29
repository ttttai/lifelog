import { useRef } from "react";
import { focusHeading } from "../../lib/focus-heading";

/** 一覧の中のチェック欄に、フォーカスを移す。 */
export function useTodoFocus() {
  const checkboxes = useRef(new Map<string, HTMLInputElement>());
  // まだ描いていないので、描いたら移るもの。
  const awaited = useRef<string>(undefined);

  return {
    /** チェック欄のrefに渡す。 */
    register: (id: string) => (checkbox: HTMLInputElement | null) => {
      if (!checkbox) return;
      checkboxes.current.set(id, checkbox);
      if (awaited.current === id) {
        awaited.current = undefined;
        checkbox.focus({ preventScroll: true });
      }
      return () => {
        checkboxes.current.delete(id);
      };
    },
    /** 一覧にあればその行へ、なければ画面の見出しへ移る。 */
    moveTo: (id: string) => {
      const checkbox = checkboxes.current.get(id);
      if (checkbox) checkbox.focus({ preventScroll: true });
      else focusHeading();
    },
    /** 続きを足した後の順番を渡すと、足した分の先頭に移る。 */
    moveToAdded: (ids: string[]) => {
      const added = ids.find((id) => !checkboxes.current.has(id));
      if (added === undefined) focusHeading();
      awaited.current = added;
    },
  };
}
