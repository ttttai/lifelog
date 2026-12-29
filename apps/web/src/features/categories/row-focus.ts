import { focusHeading } from "../../lib/focus-heading";

/**
 * フォーカスのあるボタンが、行の移動や読み直しで消えたときに、同じカテゴリの
 * 作り直されたボタンか、画面の見出しに移して失わない。
 */
export function createRowFocus() {
  const elements = new Map<string, HTMLElement>();
  let screen: HTMLElement | null = null;

  const show = (element: HTMLElement) => {
    // 指やマウスで押したときは、見ている所を動かさない。
    if (element.matches(":focus-visible")) {
      element.scrollIntoView({ block: "nearest" });
    }
  };

  return {
    /** キーボードで動かして見えなくなった行を、見える所まで出す。 */
    showRow: (name: string) => {
      const element = elements.get(name);
      if (element) show(element);
    },
    screenRef: (element: HTMLElement | null) => {
      screen = element;
    },
    /** 同じ名前の要素に移る。なければfallbackに移る。 */
    ref: (name: string, fallback?: string) => (element: HTMLElement | null) => {
      if (!element) return;
      elements.set(name, element);
      return () => {
        elements.delete(name);
        if (document.activeElement !== element) return;
        // 消えるのは描き直しの途中なので、描き終わってから移す。
        queueMicrotask(() => {
          // ほかの画面に移ったときと、もうほかの所に移っているときは動かさない。
          if (!screen || document.activeElement !== document.body) return;
          const target =
            elements.get(name) ?? (fallback && elements.get(fallback));
          if (!target) {
            focusHeading();
            return;
          }
          target.focus({ preventScroll: true });
          show(target);
        });
      };
    },
  };
}
