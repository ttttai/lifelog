import type { ReactNode } from "react";

/** 追加する種類を切り替えても引き継ぐ入力。 */
export type AddDraft = {
  title: string;
  /** nullは全員。 */
  memberId: string | null;
};

/** 追加のフォームの上に出す、種類の切り替え。 */
export type KindSwitch = (current: {
  draft: AddDraft;
  /** 保存しているか、保存してから画面を離れるまでの間。 */
  saving: boolean;
}) => ReactNode;
