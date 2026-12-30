import type { CategoryKind } from "@lifelog/contract";

/** 画面に並べる順。 */
export const KINDS: readonly CategoryKind[] = ["event", "expense", "income"];

type KindText = {
  label: string;
  /** 1件もないときに、何に使うかを伝える文。 */
  empty: string;
  /** 色の下に出す、色の使い道。 */
  colorNote: string;
  /** 非表示にしたときに残るもの。 */
  keeps: string;
  /** カテゴリを付けるもの。 */
  record: string;
};

const RECORDS = {
  colorNote: "選んだ色は、カテゴリ別の集計と一覧に使います。",
  keeps: "過去の記録は残ります",
  record: "記録",
};

export const kindTexts: Record<CategoryKind, KindText> = {
  event: {
    label: "予定",
    empty: "予定に付けるカテゴリを作ると、カレンダーを色で見分けられます",
    colorNote: "選んだ色は、カレンダーの予定に使います。",
    keeps: "付けてある予定は残ります",
    record: "予定",
  },
  expense: {
    label: "支出",
    empty: "支出に付けるカテゴリを作ると、何に使ったかを集計で見分けられます",
    ...RECORDS,
  },
  income: {
    label: "収入",
    empty: "収入に付けるカテゴリを作ると、何の収入かを集計で見分けられます",
    ...RECORDS,
  },
};

/** カテゴリの設定の画面の検索パラメータ。省略すると予定。 */
export type CategorySearch = { kind?: Exclude<CategoryKind, "event"> };

export const categorySearch = (kind: CategoryKind): CategorySearch => ({
  kind: kind === "event" ? undefined : kind,
});
