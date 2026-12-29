import type { Category, CategoryKind } from "@lifelog/contract";
import type { ReactNode } from "react";

/** 選んだカテゴリ。一覧を読まなくても出せるように、名前と色も持つ。 */
export type CategoryChoice = Pick<Category, "id" | "name" | "color">;

/** カテゴリを選ぶ画面。 */
export type CategoryPickerSlot = {
  isOpen: boolean;
  open: () => void;
  close: () => void;
  /** 置いている間、開いている。 */
  render: (props: {
    kind: CategoryKind;
    selected: CategoryChoice | null;
    /** 開いたときに付いていたもの。 */
    saved: CategoryChoice | null;
    /** nullはカテゴリなし。必ず付けるものでは、渡されない。 */
    onSelect: (category: CategoryChoice | null) => void;
    onClose: () => void;
    onReturnFocus: () => void;
  }) => ReactNode;
};
