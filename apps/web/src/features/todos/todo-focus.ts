import { focusHeading } from "../../lib/focus-heading";

const isFocused = (element: Element | null | undefined) =>
  !!element && document.activeElement === element;

const byPosition = (a: Node, b: Node) =>
  a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;

/**
 * Todoを並べる画面のフォーカスを扱う。フォーカスのある行やボタンが、読み直しなどで
 * 消えたときも、近い行か画面の見出しに移して失わない。
 *
 * refに渡す関数は、描くたびに変わると、消えたのか描き直したのかを
 * 見分けられないので、同じものを渡し続ける。
 */
export function createTodoFocus() {
  const checkboxes = new Map<string, HTMLInputElement>();
  const checkboxRefs = new Map<
    string,
    (checkbox: HTMLInputElement | null) => (() => void) | undefined
  >();
  let screen: HTMLElement | null = null;
  let undo: HTMLButtonElement | null = null;
  let more: HTMLButtonElement | null = null;
  // 知らせが消えたときに戻る行。近い順。
  let noticed: string[] = [];
  // まだ描いていないので、描いたら移るもの。
  let awaited: string | undefined;

  // 消えるのは描き直しの途中なので、描き終わってから移す。
  const rescue = (find: () => HTMLElement | undefined) =>
    queueMicrotask(() => {
      // ほかの画面に移ったときと、もうほかの所に移っているときは動かさない。
      if (!screen || document.activeElement !== document.body) return;
      const target = find();
      if (target) target.focus({ preventScroll: true });
      else focusHeading();
    });

  // その行と、なくなったときに移る行。次の行、前の行の順に、近いものから並べる。
  const nearest = (id: string) => {
    const ids = [...checkboxes]
      .sort(([, a], [, b]) => byPosition(a, b))
      .map(([id]) => id);
    const index = ids.indexOf(id);
    return [id, ...ids.slice(index + 1), ...ids.slice(0, index).reverse()];
  };
  const firstOf = (ids: string[]) =>
    ids.map((id) => checkboxes.get(id)).find((checkbox) => checkbox);

  const createCheckboxRef =
    (id: string) => (checkbox: HTMLInputElement | null) => {
      if (!checkbox) return;
      checkboxes.set(id, checkbox);
      if (awaited === id) {
        awaited = undefined;
        checkbox.focus({ preventScroll: true });
      }
      return () => {
        if (isFocused(checkbox)) {
          // 別の見出しの下に移っただけなら、同じ行に戻る。
          const ids = nearest(id);
          rescue(() => firstOf(ids));
        }
        checkboxes.delete(id);
      };
    };

  return {
    screenRef: (element: HTMLElement | null) => {
      screen = element;
    },
    checkboxRef: (id: string) => {
      const ref = checkboxRefs.get(id) ?? createCheckboxRef(id);
      checkboxRefs.set(id, ref);
      return ref;
    },
    undoRef: (button: HTMLButtonElement | null) => {
      if (!button) return;
      undo = button;
      return () => {
        undo = null;
        if (isFocused(button)) rescue(() => firstOf(noticed));
      };
    },
    /** 知らせを閉じるボタン。押した行か、その場所に来た行に移る。 */
    closeRef: (button: HTMLButtonElement | null) => () => {
      if (isFocused(button)) rescue(() => firstOf(noticed));
    },
    /** 「さらに表示」。読み直しで消えたら、最後の行に移る。 */
    moreRef: (button: HTMLButtonElement | null) => {
      if (!button) return;
      more = button;
      return () => {
        more = null;
        if (isFocused(button)) {
          rescue(() => [...checkboxes.values()].sort(byPosition).at(-1));
        }
      };
    },
    /** ほかの、消えることのあるボタンやリンク。見出しに移る。 */
    buttonRef: (button: HTMLElement | null) => () => {
      if (isFocused(button)) rescue(() => undefined);
    },
    isMounted: () => screen !== null,
    isOnMore: () => isFocused(more),
    hasUndo: () => undo !== null,
    isOnTodo: (id: string) => isFocused(checkboxes.get(id)),
    /** 行を消す前に呼ぶ。知らせが消えたら、この行か、近い行に移る。 */
    rememberRow: (id: string) => {
      noticed = nearest(id);
    },
    toUndo: () => undo?.focus({ preventScroll: true }),
    /** 行がなければ、画面の見出しへ移る。見えない所にある行は、見える所まで動かす。 */
    toTodo: (id: string) => {
      const checkbox = checkboxes.get(id);
      if (!checkbox) {
        focusHeading();
        return;
      }
      checkbox.focus({ preventScroll: true });
      checkbox
        .closest("li")
        ?.scrollIntoView({ block: "nearest", behavior: "instant" });
    },
    /** 続きを足した後の順番を渡すと、足した分の先頭に移る。 */
    toAdded: (ids: string[]) => {
      awaited = ids.find((id) => !checkboxes.has(id));
      if (awaited === undefined) focusHeading();
    },
  };
}
