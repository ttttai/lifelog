import { createContext, useContext } from "react";

/** ログインが切れていて、画面を残したまま操作を止めているか。 */
export const PausedContext = createContext(false);

/** 画面の外（Portal）に出すものは、inertを引き継がないので、これを見て自分に付ける。 */
export const usePaused = () => useContext(PausedContext);
