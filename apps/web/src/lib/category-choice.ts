import type {
  Category,
  CategoryKind,
  TransactionKind,
} from "@lifelog/contract";
import type { ReactNode, Ref } from "react";

/** 選んだカテゴリ。一覧を読まなくても出せるように、名前と色も持つ。 */
export type CategoryChoice = Pick<Category, "id" | "name" | "color">;

/** よく使うカテゴリを並べた欄に渡すもの。 */
export type CategoryGridProps = {
  kind: TransactionKind;
  id: string;
  value: CategoryChoice | null;
  error?: string;
  readOnly: boolean;
  onSelect: (category: CategoryChoice) => void;
  /** すべてのカテゴリから選ぶ画面を開く。 */
  onOpenAll: () => void;
  allRef: Ref<HTMLButtonElement>;
};

/** よく使うカテゴリを並べた欄。 */
export type CategoryGridSlot = (props: CategoryGridProps) => ReactNode;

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
    /** 一覧に出さないカテゴリの番号。 */
    excluded?: string[];
    /** nullはカテゴリなし。必ず付けるものでは、渡されない。 */
    onSelect: (category: CategoryChoice | null) => void;
    onClose: () => void;
    onReturnFocus: () => void;
  }) => ReactNode;
};
