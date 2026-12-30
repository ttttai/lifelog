import { createContext, useContext, useState } from "react";

/** ログインが切れていて、画面を残したまま操作を止めているか。 */
export const PausedContext = createContext(false);

/**
 * シートやダイアログで使う。画面の外（Portal）に出るものは、inertを引き継がないので、
 * pausedを見て自分に付ける。止めている間に開いたものは、ログインの画面からフォーカスを
 * 奪わないように、heldがfalseになるまで出さない。
 */
export function usePausedDialog() {
  const paused = useContext(PausedContext);
  const [held, setHeld] = useState(paused);
  if (held && !paused) setHeld(false);
  return { paused, held };
}
