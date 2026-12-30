import { type MouseEvent, useRef } from "react";

const INTERVAL_MS = 400;
// 続けて押したときの、指やマウスのずれ。
const DISTANCE_PX = 24;

type Tap = { x: number; y: number; at: number };

// キーボードで押したときは、detailが0になる。pointerdownは、指やマウスでも0になる。
const tapOf = ({
  type,
  detail,
  clientX,
  clientY,
  timeStamp,
}: Pick<
  globalThis.MouseEvent,
  "type" | "detail" | "clientX" | "clientY" | "timeStamp"
>): Tap | undefined =>
  detail > 0 || type === "pointerdown"
    ? { x: clientX, y: clientY, at: timeStamp }
    : undefined;

const isSamePlace = (tap: Tap | undefined, before: Tap | undefined) =>
  tap !== undefined &&
  before !== undefined &&
  tap.at - before.at < INTERVAL_MS &&
  Math.abs(tap.x - before.x) <= DISTANCE_PX &&
  Math.abs(tap.y - before.y) <= DISTANCE_PX;

/**
 * 重ねて出したものを消すボタンで呼ぶ。下にあるものが同じ場所に出てくるので、
 * ダブルタップの2回目を、何にも届けない。フォーカスはclickより前のmousedownで移り、
 * 入力欄や選択欄はそこで開くので、それも止める。
 */
export function ignoreRepeatedTap(event: MouseEvent) {
  ignoreAfter(tapOf(event), ["mousedown", "click"]);
}

function ignoreAfter(
  first: Tap | undefined,
  types: ("pointerdown" | "mousedown" | "click")[],
) {
  let before = first;
  /** 重ねて出したものが先に消えたときに、待たずにやめる。 */
  const stop = () => {
    for (const type of types) window.removeEventListener(type, ignore, true);
  };
  const ignore = (next: globalThis.MouseEvent) => {
    const tap = tapOf(next);
    if (isSamePlace(tap, before)) {
      before = tap;
      // pointerdownで止めると、mousedownが届かず、フォーカスが移るのを止められない。
      if (next.type !== "pointerdown") next.preventDefault();
      next.stopPropagation();
      return;
    }
    stop();
  };
  if (!first) return;
  for (const type of types) window.addEventListener(type, ignore, true);
  return stop;
}

// 画面を重ねて出すのは、押した後のことが多い（履歴に積む、読み込みを待つ）。
// 出たときには押した場所がわからないので、いつも最後の1回を覚えておく。
let lastTap: Tap | undefined;
if (typeof window !== "undefined") {
  window.addEventListener(
    "click",
    (event) => {
      lastTap = tapOf(event);
    },
    true,
  );
  // ブラウザの「戻る」と「進む」で出たものは、押して開いたのではない。
  // 画面の中の「戻る」は、押した直後に移る。
  window.addEventListener("popstate", ({ timeStamp }) => {
    if (lastTap && timeStamp - lastTap.at >= INTERVAL_MS) lastTap = undefined;
  });
}

/**
 * 重ねて出すものや、押したボタンと入れ替わるもののrefに渡す。開いたダブルタップの2回目を、指の下に出たものに届けない。
 * Radixはpointerdownで外側と判断して閉じるので、それも止める。
 */
export function ignoreOpeningTap(element: HTMLElement | null) {
  if (!element) return;
  // 端末が遅いと、待たされた2回目は、出た直後に押したことになる。出たものを見てから
  // 押すには短すぎる間も、2回目とみなす。
  const seen = performance.now() - INTERVAL_MS / 2;
  return ignoreAfter(
    lastTap && { ...lastTap, at: Math.max(lastTap.at, seen) },
    ["pointerdown", "mousedown", "click"],
  );
}

/**
 * 押した行が消えたり移ったりすると、次の行が同じ場所に来るので、ダブルタップの2回目で
 * 次の行まで押してしまう。それを見分ける。
 */
export function useRepeatedTap() {
  const current = useRef<Tap>(undefined);
  const removed = useRef<Tap & { id: string }>(undefined);

  return {
    /** 一覧に付ける。チェックが変わる前に、押した場所を覚える。 */
    onClickCapture: (event: MouseEvent) => {
      current.current = tapOf(event);
    },
    /** 行が消えるか移る操作をしたら呼ぶ。 */
    remember: (id: string) => {
      removed.current = current.current && { ...current.current, id };
    },
    isRepeated: (id: string) => {
      const [tap, before] = [current.current, removed.current];
      const repeated = before?.id !== id && isSamePlace(tap, before);
      // 3回以上続けて押したときも、最後に押したときから数える。
      if (repeated && tap && before)
        removed.current = { ...before, at: tap.at };
      return repeated;
    },
  };
}
