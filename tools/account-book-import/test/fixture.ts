import type { Current, Settings } from "../src/convert";
import type { OldExport } from "../src/old-export";

export const OLD_GROUP = "old-group";
export const GROUP = "group";

export const settings: Settings = {
  oldGroupId: OLD_GROUP,
  members: { "old-user1": "user1", "old-user2": "user2" },
};

type Transaction = OldExport["transactions"][number];
type Recurring = OldExport["recurring_transactions"][number];
type Shares = [user1: number, user2: number];

const allocations = ([user1, user2]: Shares) =>
  [
    { member_id: "old-user1", amount_minor: user1 },
    { member_id: "old-user2", amount_minor: user2 },
  ].filter(({ amount_minor }) => amount_minor > 0);

/** 支出を1件足す。 */
export function addExpense(
  old: OldExport,
  id: string,
  shares: Shares,
  changes: Partial<Transaction> = {},
) {
  old.transactions.push({
    id,
    group_id: OLD_GROUP,
    type: "expense",
    amount_minor: shares[0] + shares[1],
    transaction_date: "2026-10-05",
    category_id: "old-food",
    recipient_member_id: null,
    memo: null,
    created_at: "2026-10-05T03:04:05.678901+00:00",
    ...changes,
  });
  old.transaction_allocations.push(
    ...allocations(shares).map((row) => ({ transaction_id: id, ...row })),
  );
}

/** 支出の固定費を1件足す。 */
export function addFixedCost(
  old: OldExport,
  id: string,
  shares: Shares,
  changes: Partial<Recurring> = {},
) {
  old.recurring_transactions.push({
    id,
    group_id: OLD_GROUP,
    type: "expense",
    name: "電気",
    amount_minor: shares[0] + shares[1],
    day_of_month: 25,
    start_month: "2026-10-01",
    end_month: null,
    category_id: "old-utilities",
    memo: null,
    created_at: "2026-10-01T00:00:00+00:00",
    ...changes,
  });
  old.recurring_transaction_allocations.push(
    ...allocations(shares).map((row) => ({
      recurring_transaction_id: id,
      ...row,
    })),
  );
}

/** 記録のない「わが家計」。 */
export function emptyExport(): OldExport {
  const category = (
    id: string,
    type: "expense" | "income",
    name: string,
    color: string,
    sort_order: number,
    archived_at: string | null = null,
  ) => ({
    id,
    group_id: OLD_GROUP,
    type,
    name,
    color,
    sort_order,
    archived_at,
  });
  return {
    exported_at: "2026-12-30T03:00:00Z",
    groups: [
      { id: OLD_GROUP, name: "group1" },
      { id: "other-group", name: "group2" },
    ],
    members: [
      {
        id: "old-user1",
        group_id: OLD_GROUP,
        display_name: "user1",
        status: "active",
      },
      {
        id: "old-user2",
        group_id: OLD_GROUP,
        display_name: "user2",
        status: "active",
      },
    ],
    categories: [
      category("old-food", "expense", "食費", "food", 0),
      category("old-utilities", "expense", "光熱費", "utilities", 1),
      category(
        "old-travel",
        "expense",
        "旅行",
        "indigo",
        2,
        "2026-11-01T00:00:00+00:00",
      ),
      category("old-extra", "income", "臨時収入", "extra", 0),
    ],
    transactions: [],
    transaction_allocations: [],
    recurring_transactions: [],
    recurring_transaction_allocations: [],
  };
}

/** いろいろな記録が入った「わが家計」。 */
export function oldExport(): OldExport {
  const old = emptyExport();
  addExpense(old, "single", [1000, 0], { memo: "it's\n昼ごはん🍙" });
  addExpense(old, "half", [2500, 2501]);
  addExpense(old, "custom", [3000, 1000], {
    transaction_date: "2026-11-20",
    category_id: "old-travel",
  });
  old.transactions.push({
    id: "income",
    group_id: OLD_GROUP,
    type: "income",
    amount_minor: 8000,
    transaction_date: "2026-11-25",
    category_id: "old-extra",
    recipient_member_id: "old-user2",
    memo: null,
    created_at: "2026-11-25T00:00:00+00:00",
  });
  addFixedCost(old, "electricity", [3000, 3001], { memo: "口座振替" });
  addFixedCost(old, "ended", [0, 500], {
    name: "動画",
    category_id: "old-food",
    end_month: "2026-11-01",
  });
  old.recurring_transactions.push({
    id: "salary",
    group_id: OLD_GROUP,
    type: "income",
    name: "給与",
    amount_minor: 200000,
    day_of_month: 25,
    start_month: "2026-10-01",
    end_month: null,
    category_id: "old-extra",
    memo: null,
    created_at: "2026-10-01T00:00:00+00:00",
  });
  return old;
}

export const current = (changes: Partial<Current> = {}): Current => ({
  groupId: GROUP,
  memberIds: ["user1", "user2"],
  categories: [
    { id: "food", kind: "expense", name: "食費", sortOrder: 0 },
    { id: "utilities", kind: "expense", name: "水道光熱", sortOrder: 3 },
    { id: "salary-category", kind: "income", name: "給与", sortOrder: 0 },
  ],
  recordIds: new Set(),
  ...changes,
});

/** 家計簿の表だけを書き出したファイル。Wranglerと同じく、参照する表より先に行が出ることがある。 */
export const LIFELOG_SQL = `PRAGMA defer_foreign_keys=TRUE;
INSERT INTO "transaction_shares" ("group_id","transaction_id","member_id","amount") VALUES('group','existing','user1',700);
INSERT INTO "transaction_shares" ("group_id","transaction_id","member_id","amount") VALUES('group','existing','user2',0);
INSERT INTO "groups" ("id","name","created_at") VALUES('group','group1','2026-12-30T00:00:00.000Z');
INSERT INTO "memberships" ("id","group_id","user_id","display_name","color","created_at") VALUES('user2','group','account2','user2','pink','2026-12-30T00:00:02.000Z');
INSERT INTO "memberships" ("id","group_id","user_id","display_name","color","created_at") VALUES('user1','group','account1','user1','blue','2026-12-30T00:00:01.000Z');
INSERT INTO "categories" ("id","group_id","kind","name","color","sort_order","hidden_at") VALUES('food','group','expense','食費','green',0,NULL);
INSERT INTO "categories" ("id","group_id","kind","name","color","sort_order","hidden_at") VALUES('utilities','group','expense','水道光熱','amber',3,NULL);
INSERT INTO "categories" ("id","group_id","kind","name","color","sort_order","hidden_at") VALUES('salary-category','group','income','給与','green',0,NULL);
INSERT INTO "transactions" ("id","group_id","kind","member_id","category_id","amount","date","split_method","note","created_at","version") VALUES('existing','group','expense',NULL,'food',700,'2026-12-29','single',NULL,'2026-12-29T00:00:00.000Z',1);
`;
