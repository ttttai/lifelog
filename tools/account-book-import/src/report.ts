import { type ImportRows, KIND_NAMES, type Problem } from "./convert";
import type { OldExport } from "./old-export";
import type { Totals } from "./totals";

export type Duplicates = {
  transactions: {
    date: string;
    kind: "expense" | "income";
    amount: number;
    category: string;
    note: string | null;
  }[];
  fixedCosts: { name: string }[];
};

const yen = (amount: number) => amount.toLocaleString("ja-JP");
const cell = (value: string) =>
  value.replaceAll("|", "\\|").replaceAll("\n", " ");

function table(headers: string[], rows: string[][]): string {
  if (rows.length === 0) return "ありません。\n";
  return [headers, headers.map(() => "---"), ...rows]
    .map((row) => `| ${row.map(cell).join(" | ")} |\n`)
    .join("");
}

/** 取り込めない理由だけの一覧。 */
export const toStoppedReport = (problems: Problem[]): string =>
  `# 取り込めない記録\n\nimport.sqlは作っていません。\n\n${table(
    ["記録", "理由"],
    problems.map(({ record, reason }) => [record, reason]),
  )}`;

/** 利用者が、本番に入れる前に見る一覧。 */
export function toReport({
  old,
  oldGroupId,
  rows,
  totals,
  members,
  categoryNames,
  categoryIds,
  duplicates,
}: {
  old: OldExport;
  oldGroupId: string;
  rows: ImportRows;
  totals: Totals;
  members: { id: string; name: string }[];
  /** 入れた後のLifeLogの、カテゴリの番号と名前。 */
  categoryNames: ReadonlyMap<string, string>;
  categoryIds: ReadonlyMap<string, string>;
  duplicates: Duplicates;
}): string {
  const amounts = new Map<string, number>();
  for (const [key, { amount }] of totals) {
    const [month, kind, , member] = key.split("|");
    const monthly = `${month}|${kind}|${member}`;
    amounts.set(monthly, (amounts.get(monthly) ?? 0) + amount);
  }
  const months = new Set([...totals.keys()].map((key) => key.slice(0, 7)));
  const people = [{ id: "all", name: "全体" }, ...members];
  const kinds = ["expense", "income"] as const;
  const columns = kinds.flatMap((kind) =>
    people.map(({ id, name }) => ({ kind, id, name })),
  );
  const added = new Map(rows.categories.map((row) => [row.id, row]));
  const recurring = old.recurring_transactions.filter(
    ({ group_id }) => group_id === oldGroupId,
  );

  return `# 取り込む内容の確認

手元で試し、月、種類、カテゴリ、メンバーごとの件数と合計が一致しました。

## 件数

${table(
  ["種類", "件数"],
  [
    ...kinds.map((kind) => [
      KIND_NAMES[kind],
      String(rows.transactions.filter((row) => row.kind === kind).length),
    ]),
    ["固定費", String(rows.fixedCosts.length)],
    ["新しく足すカテゴリ", String(rows.categories.length)],
  ],
)}
## 月ごとの合計

「わが家計」の画面と、一人ずつ比べてください。二人の対応を逆に書いていても、件数と合計の確認では気づけません。支出の固定費を含みます。固定の収入は移さないので、収入はその分だけ「わが家計」より少なくなります。

${table(
  ["月", ...columns.map(({ kind, name }) => `${KIND_NAMES[kind]}（${name}）`)],
  [...months]
    .toSorted()
    .map((month) => [
      month,
      ...columns.map(({ kind, id }) =>
        yen(amounts.get(`${month}|${kind}|${id}`) ?? 0),
      ),
    ]),
)}
## カテゴリの移す先

別のカテゴリにまとめるときは、settings.jsonのcategoriesに \`"expense:元の名前": "移す先の名前"\` を足します（収入は \`income\`）。

${table(
  ["種類", "わが家計", "LifeLog", "扱い"],
  old.categories.flatMap(({ id, type, name }) => {
    const target = categoryIds.get(id);
    if (!target) return [];
    const row = added.get(target);
    return [
      [
        KIND_NAMES[type],
        name,
        categoryNames.get(target) ?? "",
        row
          ? `新しく足す${row.hidden_at ? "（非表示）" : ""}`
          : "今あるカテゴリ",
      ],
    ];
  }),
)}
## 重複の候補

LifeLogに、日付、金額、カテゴリが同じ記録か、名前が同じ固定費がすでにあります。同じ記録なら、LifeLogに入力したほうをアプリで消してから、試しをやり直します。別々の記録なら、そのままにします。

### 支出と収入

${table(
  ["日付", "種類", "金額", "カテゴリ", "LifeLogのメモ"],
  duplicates.transactions.map(({ date, kind, amount, category, note }) => [
    date,
    KIND_NAMES[kind],
    yen(amount),
    category,
    note ?? "",
  ]),
)}
### 固定費

${table(
  ["名前"],
  duplicates.fixedCosts.map(({ name }) => [name]),
)}
## メモが入らない固定費

LifeLogの固定費にはメモがないので、名前だけを移します。

${table(
  ["名前", "メモ"],
  recurring.flatMap(({ type, name, memo }) =>
    type === "expense" && memo ? [[name, memo]] : [],
  ),
)}
## 移さない固定の収入

${table(
  ["名前", "金額", "始まる月", "最後の月"],
  recurring
    .filter(({ type }) => type === "income")
    .map(({ name, amount_minor, start_month, end_month }) => [
      name,
      yen(amount_minor),
      start_month.slice(0, 7),
      end_month?.slice(0, 7) ?? "終わりなし",
    ]),
)}`;
}
