import { useState } from "react";

const KEY = "lifelog:assetAmountHidden";

/** 家計簿の上の資産額を隠すか。次に開いたときも同じになるように、端末ごとに覚える。最初は隠さない。 */
export function useAmountHidden() {
  const [hidden, setHidden] = useState(
    () => localStorage.getItem(KEY) === "true",
  );
  return {
    hidden,
    toggle() {
      localStorage.setItem(KEY, String(!hidden));
      setHidden(!hidden);
    },
  };
}
