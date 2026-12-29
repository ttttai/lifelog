import { useSyncExternalStore } from "react";

// 拡大していなくても、倍率が1からわずかにずれることがある。
export const isZoomed = () => (window.visualViewport?.scale ?? 1) > 1.01;

function subscribe(onChange: () => void) {
  window.visualViewport?.addEventListener("resize", onChange);
  return () => window.visualViewport?.removeEventListener("resize", onChange);
}

/** 指で画面を拡大しているか。拡大中は、1本の指の動きを画面の移動に使う。 */
export const useZoomed = () => useSyncExternalStore(subscribe, isZoomed);
