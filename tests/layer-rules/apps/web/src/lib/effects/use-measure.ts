// 描画の前に大きさを測り、スタイルを差し込むため。
import { useInsertionEffect, useLayoutEffect } from "react";

export const useMeasure = (run: () => void) => {
  useInsertionEffect(run, [run]);
  useLayoutEffect(run, [run]);
};
