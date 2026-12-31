import { SEARCH_TEXT_MAX_LENGTH } from "@lifelog/contract";
import { useRef, useState } from "react";

// 続けて入力している間は、探さない。
const WAIT_MS = 300;

/** 入力中の言葉。入力が止まったときに、前後の空白を除いてonSearchに渡す。 */
export function useSearchText(
  initial: string,
  onSearch: (text: string) => void,
) {
  const [text, setText] = useState(initial);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // 画面を離れた後に、URLを変えないようにする。
  const [cancelOnLeave] = useState(
    () => () => () => clearTimeout(timer.current),
  );

  /** すぐに探し、探した言葉を返す。 */
  const search = (next: string) => {
    clearTimeout(timer.current);
    setText(next);
    const trimmed = next.trim();
    onSearch(trimmed);
    return trimmed;
  };
  return {
    text,
    change(next: string) {
      const typed = next.slice(0, SEARCH_TEXT_MAX_LENGTH);
      clearTimeout(timer.current);
      setText(typed);
      timer.current = setTimeout(() => search(typed), WAIT_MS);
    },
    search,
    /** 入力欄を含む要素のrefに渡す。 */
    cancelOnLeave,
  };
}
