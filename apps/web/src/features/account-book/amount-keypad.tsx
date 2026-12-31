import {
  type MouseEvent,
  type ReactNode,
  type RefObject,
  useRef,
  useState,
} from "react";
import { cn } from "../../lib/cn";
import {
  ignoreOpeningTap,
  ignoreRepeatedTap,
} from "../../lib/use-repeated-tap";

const DIGITS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "00", "0"];

// キーの高さは変えないので、文字を大きくしても、キーに収まるように抑える。
const keyClass =
  "flex cursor-pointer touch-manipulation items-center justify-center rounded-lg select-none focus-visible:outline-2 focus-visible:outline-link";
const digitClass =
  "bg-white text-[min(1.375rem,34px)]/none font-medium active:bg-line";
const actionClass = "bg-line active:bg-faint";

/** 打ったことにする。カンマとカーソルは、端末のキーボードで打ったときと同じ処理で直る。 */
function edit(input: HTMLInputElement, text: string) {
  if (input.readOnly) return;
  const end = input.selectionEnd ?? input.value.length;
  let start = input.selectionStart ?? end;
  if (!text && start === end) start -= 1;
  if (start < 0) return;
  input.setRangeText(text, start, end, "end");
  input.dispatchEvent(
    new InputEvent("input", {
      bubbles: true,
      inputType: text ? "insertText" : "deleteContentBackward",
    }),
  );
}

type Props = {
  ref: RefObject<HTMLDivElement | null>;
  /** 保存するフォームのid。 */
  form: string;
  /** 打つ欄。 */
  target: RefObject<HTMLInputElement | null>;
  saving: boolean;
  onClose: () => void;
};

/** 画面の下に出す、金額を打つキー。 */
export function AmountKeypad({ ref, form, target, saving, onClose }: Props) {
  const [typed, setTyped] = useState<string>();

  const type = (text: string) => {
    const input = target.current;
    if (!input) return;
    // キーにフォーカスがあるのは、外付けのキーボードや読み上げで押したとき。
    if (!ref.current?.contains(document.activeElement)) {
      input.focus({ preventScroll: true });
    }
    edit(input, text);
    setTyped(input.value || "0");
  };

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: キーを押しても、打つ欄からフォーカスを移さないためだけに使う
    <div
      ref={ref}
      data-amount-keypad=""
      onMouseDown={(event) => event.preventDefault()}
      className="sticky bottom-0 z-10 order-last -mx-5 mt-4 bg-surface px-2 pt-2 pb-[calc(8px+env(safe-area-inset-bottom))]"
    >
      <fieldset
        ref={ignoreOpeningTap}
        aria-label="金額のキーパッド"
        className="grid min-w-0 auto-rows-[50px] grid-cols-4 gap-1.5"
      >
        {DIGITS.map((digit) => (
          <Key key={digit} onPress={() => type(digit)} className={digitClass}>
            {digit}
          </Key>
        ))}
        <button
          type="button"
          aria-label="キーパッドを閉じる"
          onClick={(event) => {
            // 閉じると、下にあったものが同じ場所に出てくる。
            ignoreRepeatedTap(event);
            // 押したキーが消えるので、フォーカスを欄に戻す。
            if (ref.current?.contains(document.activeElement)) {
              target.current?.focus();
            }
            onClose();
          }}
          className={cn(keyClass, actionClass)}
        >
          <Icon path="M6 9l6 6 6-6" className="stroke-2" />
        </button>
        <Key
          label="1文字消す"
          onPress={() => type("")}
          className={cn(actionClass, "col-start-4 row-span-2 row-start-1")}
        >
          <Icon
            path="M10 5a2 2 0 0 0-1.344.519l-6.328 5.74a1 1 0 0 0 0 1.481l6.328 5.741A2 2 0 0 0 10 19h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2zM12 9l6 6M18 9l-6 6"
            className="stroke-[1.8]"
          />
        </Key>
        <button
          type="submit"
          form={form}
          aria-disabled={saving || undefined}
          onClick={(event: MouseEvent) => ignoreRepeatedTap(event)}
          className={cn(
            keyClass,
            "col-start-4 row-span-2 row-start-3 bg-ink text-[min(1rem,28px)]/none font-bold text-white aria-disabled:cursor-default aria-disabled:opacity-50",
          )}
        >
          保存
        </button>
      </fieldset>
      <p role="status" className="sr-only">
        {typed && `${typed}円`}
      </p>
    </div>
  );
}

/**
 * 打つキー。続けて速く打つと、前の指を離す前に次を押すので、clickが届かないことがある。
 * 指が触れたときに打つ。
 */
function Key({
  label,
  onPress,
  className,
  children,
}: {
  label?: string;
  onPress: () => void;
  className: string;
  children: ReactNode;
}) {
  const pressed = useRef(false);
  return (
    <button
      type="button"
      aria-label={label}
      onPointerDown={({ button }) => {
        if (button !== 0) return;
        pressed.current = true;
        onPress();
      }}
      onClick={() => {
        // 読み上げや外付けのキーボードで押すと、clickだけが届く。
        if (!pressed.current) onPress();
        pressed.current = false;
      }}
      onPointerCancel={() => {
        pressed.current = false;
      }}
      className={cn(keyClass, className)}
    >
      {children}
    </button>
  );
}

function Icon({ path, className }: { path: string; className: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className={cn(
        "size-6 fill-none stroke-ink [stroke-linecap:round] [stroke-linejoin:round]",
        className,
      )}
    >
      <path d={path} />
    </svg>
  );
}
