import {
  createContext,
  type SyntheticEvent,
  use,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";
import { useTouch } from "../../lib/use-touch";

/** 中にある金額の欄を、アプリのキーパッドで打つか。 */
export const UsesKeypad = createContext(false);

/** 金額の欄に付ける属性。キーパッドで打つ欄では、端末のキーボードを出さない。 */
export const useKeypadInput = () =>
  use(UsesKeypad) && ({ inputMode: "none", "data-keypad-input": "" } as const);

/** 押した欄。欄の名前を押したときも、その欄とみなす。 */
function controlOf(target: EventTarget) {
  if (!(target instanceof Element)) return null;
  const pressed = target.closest("label, input, textarea, button");
  return pressed instanceof HTMLLabelElement ? pressed.control : pressed;
}

// 動かした欄とキーパッドの間に空ける幅。
const GAP = 16;

/** 金額のキーパッドを、いつ出して、どの欄に打つか。 */
export function useAmountKeypad(initiallyOpen: boolean) {
  const enabled = useTouch();
  const [open, setOpen] = useState(initiallyOpen);
  const target = useRef<HTMLInputElement>(null);
  const keypad = useRef<HTMLDivElement>(null);

  // iPhoneのSafariは、ボタンやラジオボタンを押してもフォーカスを移さないので、clickも見る。
  const follow = (event: SyntheticEvent) => {
    if (!enabled) return;
    const control = controlOf(event.target);
    if (!control) return;
    if (
      control instanceof HTMLInputElement &&
      control.matches("[data-keypad-input]")
    ) {
      target.current = control;
      if (!open) flushSync(() => setOpen(true));
      // 下のほうの欄は、出したキーパッドに隠れる。iPhoneのSafariのscrollIntoViewは、
      // scroll-paddingを足しても動かないので、自分で計算する。
      const hidden =
        control.getBoundingClientRect().bottom -
        (keypad.current?.getBoundingClientRect().top ?? Infinity);
      if (hidden > 0) window.scrollBy(0, hidden + GAP);
      return;
    }
    // カテゴリを選んでも、続けて金額を直せるようにする。
    if (!control.closest("fieldset[name=categoryId]")) setOpen(false);
  };

  return {
    enabled,
    isOpen: enabled && open,
    target,
    ref: keypad,
    close: () => setOpen(false),
    /** フォームに付ける。 */
    formProps: { onFocus: follow, onClick: follow },
  };
}
