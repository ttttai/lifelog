import { type ChangeEvent, type CompositionEvent, useRef } from "react";
import { formatTypedYen } from "../../lib/yen";

// 打つたびに値を書き換えるので、ブラウザの取り消しとやり直しは別の金額を作る。
// ReactのonBeforeInputには届かないので、要素に直接付ける。
function preventHistory(input: HTMLInputElement | null) {
  const prevent = (event: InputEvent) => {
    if (event.inputType === "historyUndo" || event.inputType === "historyRedo")
      event.preventDefault();
  };
  input?.addEventListener("beforeinput", prevent);
  return () => input?.removeEventListener("beforeinput", prevent);
}

/** 金額の入力欄に付ける属性。打っている間もカンマで区切る。 */
export function useYenInput(onChange: (text: string) => void) {
  const composing = useRef(false);

  const accept = (input: HTMLInputElement, forward = false) => {
    const next = formatTypedYen(
      input.value,
      input.selectionStart ?? input.value.length,
    );
    if (next.text !== input.value) {
      // Reactが描き直すときに入れると、カーソルが末尾に飛ぶ。
      input.value = next.text;
      // カンマを消しても元に戻るので、右に消していくときは飛び越える。
      const caret =
        next.caret + Number(forward && next.text[next.caret] === ",");
      input.setSelectionRange(caret, caret);
    }
    onChange(next.text);
  };

  return {
    ref: preventHistory,
    type: "text",
    inputMode: "numeric",
    autoComplete: "off",
    onChange: ({ target, nativeEvent }: ChangeEvent<HTMLInputElement>) => {
      const inputType = "inputType" in nativeEvent && nativeEvent.inputType;
      // 変換の途中で書き換えると、入力がやり直しになる。
      if (composing.current) onChange(target.value);
      else accept(target, inputType === "deleteContentForward");
    },
    onCompositionStart: () => {
      composing.current = true;
    },
    onCompositionEnd: ({
      currentTarget,
    }: CompositionEvent<HTMLInputElement>) => {
      composing.current = false;
      accept(currentTarget);
    },
  } as const;
}
