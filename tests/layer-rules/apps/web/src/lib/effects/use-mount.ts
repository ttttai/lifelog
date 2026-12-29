// 外部との同期のため。
import { useEffect } from "react";

export const useMount = (run: () => void) => useEffect(run, [run]);
