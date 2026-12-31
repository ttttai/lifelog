import { useSyncExternalStore } from "react";

// 主に指で操作する端末。マウスもつないだPCは含まない。
const query = () => window.matchMedia("(pointer: coarse)");

function subscribe(onChange: () => void) {
  const list = query();
  list.addEventListener("change", onChange);
  return () => list.removeEventListener("change", onChange);
}

/** スマホのように、主に指で操作する端末か。 */
export const useTouch = () =>
  useSyncExternalStore(subscribe, () => query().matches);
