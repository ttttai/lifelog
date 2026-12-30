import type { ImportRows } from "./convert";

type Value = string | number | null;

// 参照される表を先に入れる。
const TABLES: [keyof ImportRows, string][] = [
  ["categories", "categories"],
  ["transactions", "transactions"],
  ["transactionShares", "transaction_shares"],
  ["fixedCosts", "fixed_costs"],
  ["fixedCostRevisions", "fixed_cost_revisions"],
  ["fixedCostShares", "fixed_cost_shares"],
];

const literal = (value: Value) =>
  typeof value === "string"
    ? `'${value.replaceAll("'", "''")}'`
    : String(value ?? "NULL");

const insert = (table: string, row: Record<string, Value>) =>
  `INSERT INTO ${table} (${Object.keys(row).join(", ")}) VALUES (${Object.values(row).map(literal).join(", ")});\n`;

/** 入れるものがなければ空になる。BEGINとCOMMITは、D1が受け付けないので入れない。 */
export const toSql = (rows: ImportRows): string =>
  TABLES.flatMap(([key, table]) =>
    rows[key].map((row) => insert(table, row)),
  ).join("");
