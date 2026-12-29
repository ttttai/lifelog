import type {
  LocalDate,
  SplitMethod,
  TransactionKind,
} from "@lifelog/contract";
import type { ReactNode } from "react";
import type { CategoryChoice } from "./category-choice";

/** 支出と収入の入力。どちらにも同じものを使い、切り替えても引き継ぐ。 */
export type TransactionInput = {
  /** 入力欄の文字のまま。 */
  amount: string;
  date: string;
  /** 受け取った人。収入だけで使う。 */
  memberId: string;
  note: string;
  /** カテゴリは種類ごとに分かれるので、別々に覚える。 */
  categories: Partial<Record<TransactionKind, CategoryChoice | null>>;
  splitMethod: SplitMethod;
  /** 「一人」で負担する人。画面では選ばず、保存済みの記録ではその人のままにする。 */
  bearerId: string;
  /** 「カスタム」で最後に入力した負担額。もう片方は、残りから決まる。 */
  customShare?: { memberId: string; amount: string };
};

/** 追加する記録の種類。 */
export type AddKind = "event" | "todo" | TransactionKind;

/** 追加する種類を切り替えても引き継ぐ入力。 */
export type AddDraft = {
  title: string;
  /** nullは全員。 */
  memberId: string | null;
  /** 予定だけにある。Todoに切り替えても、予定に戻したときのために残す。 */
  category?: CategoryChoice | null;
  /** 支出と収入に最初に入れておく日付。予定やTodoには使わない。 */
  transactionDate?: LocalDate;
  /** 支出と収入だけにある。予定やTodoに切り替えても残す。 */
  transaction?: TransactionInput;
  /** 種類ごとの、保存する記録のid。入力と一緒に残し、一緒に消す。 */
  ids?: Record<AddKind, string>;
};

/** 追加のフォームの上に出す、種類の切り替え。 */
export type KindSwitch = (current: {
  /** 今の種類にある入力だけ。 */
  draft: Partial<AddDraft>;
  /** 保存しているか、保存してから画面を離れるまでの間。 */
  saving: boolean;
}) => ReactNode;
