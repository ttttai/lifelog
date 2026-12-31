import {
  ASSET_KINDS,
  CATEGORY_COLORS,
  CATEGORY_KINDS,
  MEMBER_COLORS,
  RECURRENCES,
  SPLIT_METHODS,
  TRANSACTION_KINDS,
} from "@lifelog/domain";
import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  unique,
} from "drizzle-orm/sqlite-core";

// 日時はUTCのISO 8601の文字列で持つ。
export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  email: text("email").notNull().unique(),
  createdAt: text("created_at").notNull(),
});

export const groups = sqliteTable("groups", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  createdAt: text("created_at").notNull(),
});

export const memberships = sqliteTable(
  "memberships",
  {
    id: text("id").primaryKey(),
    groupId: text("group_id")
      .notNull()
      .references(() => groups.id),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    displayName: text("display_name").notNull(),
    color: text("color", { enum: MEMBER_COLORS }).notNull(),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    unique().on(table.groupId, table.userId),
    // ほかのテーブルが、グループの番号と組でメンバーを参照する。
    unique().on(table.groupId, table.id),
  ],
);

export const invitations = sqliteTable("invitations", {
  id: text("id").primaryKey(),
  groupId: text("group_id")
    .notNull()
    .references(() => groups.id),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: text("expires_at").notNull(),
  usedAt: text("used_at"),
  revokedAt: text("revoked_at"),
  createdAt: text("created_at").notNull(),
});

export const categories = sqliteTable(
  "categories",
  {
    id: text("id").primaryKey(),
    groupId: text("group_id")
      .notNull()
      .references(() => groups.id),
    kind: text("kind", { enum: CATEGORY_KINDS }).notNull(),
    name: text("name").notNull(),
    color: text("color", { enum: CATEGORY_COLORS }).notNull(),
    sortOrder: integer("sort_order").notNull(),
    // nullは表示中。
    hiddenAt: text("hidden_at"),
  },
  (table) => [
    check(
      "categories_kind",
      sql`${table.kind} IN ('event', 'expense', 'income')`,
    ),
    check(
      "categories_color",
      sql`${table.color} IN ('red', 'orange', 'amber', 'lime', 'green', 'teal', 'sky', 'blue', 'violet', 'fuchsia', 'pink', 'slate', 'peach', 'yellow', 'spring', 'mint', 'aqua', 'lavender', 'wine', 'brown', 'olive', 'forest', 'navy', 'charcoal')`,
    ),
    // ほかのテーブルが、グループの番号と種類を組にして、カテゴリを参照する。
    unique().on(table.groupId, table.id, table.kind),
  ],
);

// 日付は`YYYY-MM-DD`、時刻は`HH:MM`で持つ。
export const events = sqliteTable(
  "events",
  {
    id: text("id").primaryKey(),
    groupId: text("group_id")
      .notNull()
      .references(() => groups.id),
    // nullは全員の予定。
    memberId: text("member_id"),
    // nullはカテゴリなし。
    categoryId: text("category_id"),
    // いつもevent。予定のカテゴリだけを指せるように、参照する組に入れる。
    categoryKind: text("category_kind", { enum: ["event"] })
      .notNull()
      .default("event"),
    title: text("title").notNull(),
    startDate: text("start_date").notNull(),
    endDate: text("end_date").notNull(),
    startTime: text("start_time"),
    endTime: text("end_time"),
    location: text("location"),
    note: text("note"),
    recurrence: text("recurrence", { enum: RECURRENCES })
      .notNull()
      .default("none"),
    recurrenceUntil: text("recurrence_until"),
    version: integer("version").notNull().default(1),
  },
  (table) => [
    check(
      "events_recurrence",
      sql`${table.recurrence} IN ('none', 'daily', 'weekly', 'monthly', 'yearly')`,
    ),
    check("events_date_order", sql`${table.endDate} >= ${table.startDate}`),
    check(
      "events_time_pair",
      sql`(${table.startTime} IS NULL) = (${table.endTime} IS NULL)`,
    ),
    check(
      "events_time_order",
      sql`${table.endDate} > ${table.startDate} OR ${table.startTime} IS NULL OR ${table.endTime} > ${table.startTime}`,
    ),
    check(
      "events_recurrence_until",
      sql`${table.recurrenceUntil} IS NULL OR ${table.recurrenceUntil} >= ${table.startDate}`,
    ),
    // Todoが、グループの番号と組で予定を参照する。
    unique().on(table.groupId, table.id),
    foreignKey({
      columns: [table.groupId, table.memberId],
      foreignColumns: [memberships.groupId, memberships.id],
    }),
    check("events_category_kind", sql`${table.categoryKind} = 'event'`),
    foreignKey({
      columns: [table.groupId, table.categoryId, table.categoryKind],
      foreignColumns: [categories.groupId, categories.id, categories.kind],
    }),
    index("events_group_start_date").on(table.groupId, table.startDate),
  ],
);

export const todos = sqliteTable(
  "todos",
  {
    id: text("id").primaryKey(),
    groupId: text("group_id")
      .notNull()
      .references(() => groups.id),
    // nullは予定への紐づけなし。
    eventId: text("event_id"),
    // nullは全員のTodo。
    memberId: text("member_id"),
    title: text("title").notNull(),
    dueDate: text("due_date"),
    note: text("note"),
    // nullは未完了。
    completedAt: text("completed_at"),
    version: integer("version").notNull().default(1),
  },
  (table) => [
    foreignKey({
      columns: [table.groupId, table.eventId],
      foreignColumns: [events.groupId, events.id],
    }),
    foreignKey({
      columns: [table.groupId, table.memberId],
      foreignColumns: [memberships.groupId, memberships.id],
    }),
    index("todos_group_due_date").on(table.groupId, table.dueDate),
    index("todos_group_event").on(table.groupId, table.eventId),
  ],
);

// 金額は円の整数で持つ。
export const transactions = sqliteTable(
  "transactions",
  {
    id: text("id").primaryKey(),
    groupId: text("group_id")
      .notNull()
      .references(() => groups.id),
    kind: text("kind", { enum: TRANSACTION_KINDS }).notNull(),
    // 受け取った人。支出はnullで、誰の分かは負担額で決まる。
    memberId: text("member_id"),
    categoryId: text("category_id").notNull(),
    amount: integer("amount").notNull(),
    date: text("date").notNull(),
    // 収入はnull。
    splitMethod: text("split_method", { enum: SPLIT_METHODS }),
    note: text("note"),
    // 同じ日の記録を、作った順に並べる。
    createdAt: text("created_at").notNull(),
    version: integer("version").notNull().default(1),
  },
  (table) => [
    check("transactions_kind", sql`${table.kind} IN ('expense', 'income')`),
    check("transactions_amount", sql`${table.amount} > 0`),
    check(
      "transactions_split_method",
      sql`${table.splitMethod} IN ('single', 'half', 'custom')`,
    ),
    check(
      "transactions_split_of_expense",
      sql`(${table.kind} = 'expense') = (${table.splitMethod} IS NOT NULL)`,
    ),
    check(
      "transactions_member_of_income",
      sql`(${table.kind} = 'income') = (${table.memberId} IS NOT NULL)`,
    ),
    // 負担額が、グループの番号と組で支出を参照する。
    unique().on(table.groupId, table.id),
    foreignKey({
      columns: [table.groupId, table.memberId],
      foreignColumns: [memberships.groupId, memberships.id],
    }),
    foreignKey({
      columns: [table.groupId, table.categoryId, table.kind],
      foreignColumns: [categories.groupId, categories.id, categories.kind],
    }),
    index("transactions_group_date").on(table.groupId, table.date),
  ],
);

// 支出を、誰がいくら負担したか。
export const transactionShares = sqliteTable(
  "transaction_shares",
  {
    groupId: text("group_id").notNull(),
    transactionId: text("transaction_id").notNull(),
    memberId: text("member_id").notNull(),
    amount: integer("amount").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.transactionId, table.memberId] }),
    check("transaction_shares_amount", sql`${table.amount} >= 0`),
    foreignKey({
      columns: [table.groupId, table.transactionId],
      foreignColumns: [transactions.groupId, transactions.id],
    }).onDelete("cascade"),
    foreignKey({
      columns: [table.groupId, table.memberId],
      foreignColumns: [memberships.groupId, memberships.id],
    }),
  ],
);

export const fixedCosts = sqliteTable(
  "fixed_costs",
  {
    id: text("id").primaryKey(),
    groupId: text("group_id")
      .notNull()
      .references(() => groups.id),
    name: text("name").notNull(),
    // 最後の月。nullは終わりなし。月は`YYYY-MM`で持つ。
    endMonth: text("end_month"),
    version: integer("version").notNull().default(1),
  },
  // 変更の履歴が、グループの番号と組で固定費を参照する。
  (table) => [unique().on(table.groupId, table.id)],
);

// 固定費の内容が、何月からどう変わったか。最初の行が、始まる月になる。
export const fixedCostRevisions = sqliteTable(
  "fixed_cost_revisions",
  {
    id: text("id").primaryKey(),
    groupId: text("group_id").notNull(),
    fixedCostId: text("fixed_cost_id").notNull(),
    effectiveMonth: text("effective_month").notNull(),
    amount: integer("amount").notNull(),
    categoryId: text("category_id").notNull(),
    // いつもexpense。支出のカテゴリだけを指せるように、参照する組に入れる。
    categoryKind: text("category_kind", { enum: ["expense"] })
      .notNull()
      .default("expense"),
    splitMethod: text("split_method", { enum: SPLIT_METHODS }).notNull(),
    dayOfMonth: integer("day_of_month").notNull(),
  },
  (table) => [
    check("fixed_cost_revisions_amount", sql`${table.amount} > 0`),
    check(
      "fixed_cost_revisions_category_kind",
      sql`${table.categoryKind} = 'expense'`,
    ),
    check(
      "fixed_cost_revisions_split_method",
      sql`${table.splitMethod} IN ('single', 'half', 'custom')`,
    ),
    check(
      "fixed_cost_revisions_day_of_month",
      sql`${table.dayOfMonth} BETWEEN 1 AND 31`,
    ),
    unique().on(table.fixedCostId, table.effectiveMonth),
    // 負担額が、グループの番号と組で変更の履歴を参照する。
    unique().on(table.groupId, table.id),
    foreignKey({
      columns: [table.groupId, table.fixedCostId],
      foreignColumns: [fixedCosts.groupId, fixedCosts.id],
    }).onDelete("cascade"),
    foreignKey({
      columns: [table.groupId, table.categoryId, table.categoryKind],
      foreignColumns: [categories.groupId, categories.id, categories.kind],
    }),
  ],
);

// その内容のときに、誰がいくら負担するか。
export const fixedCostShares = sqliteTable(
  "fixed_cost_shares",
  {
    groupId: text("group_id").notNull(),
    revisionId: text("revision_id").notNull(),
    memberId: text("member_id").notNull(),
    amount: integer("amount").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.revisionId, table.memberId] }),
    check("fixed_cost_shares_amount", sql`${table.amount} >= 0`),
    foreignKey({
      columns: [table.groupId, table.revisionId],
      foreignColumns: [fixedCostRevisions.groupId, fixedCostRevisions.id],
    }).onDelete("cascade"),
    foreignKey({
      columns: [table.groupId, table.memberId],
      foreignColumns: [memberships.groupId, memberships.id],
    }),
  ],
);

// 1か月の予算。monthから、次の行の前の月まで効く。月は`YYYY-MM`で持つ。
export const budgets = sqliteTable(
  "budgets",
  {
    groupId: text("group_id")
      .notNull()
      .references(() => groups.id),
    month: text("month").notNull(),
    // 予算を付けていないカテゴリの支出を受け止める分。
    buffer: integer("buffer").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.groupId, table.month] }),
    check("budgets_buffer", sql`${table.buffer} >= 0`),
  ],
);

// カテゴリごとの予算。カテゴリを削除すると、一緒に消える。
export const budgetItems = sqliteTable(
  "budget_items",
  {
    groupId: text("group_id").notNull(),
    month: text("month").notNull(),
    categoryId: text("category_id").notNull(),
    // いつもexpense。支出のカテゴリだけを指せるように、参照する組に入れる。
    categoryKind: text("category_kind", { enum: ["expense"] })
      .notNull()
      .default("expense"),
    amount: integer("amount").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.groupId, table.month, table.categoryId] }),
    check("budget_items_amount", sql`${table.amount} > 0`),
    check("budget_items_category_kind", sql`${table.categoryKind} = 'expense'`),
    foreignKey({
      columns: [table.groupId, table.month],
      foreignColumns: [budgets.groupId, budgets.month],
    }).onDelete("cascade"),
    foreignKey({
      columns: [table.groupId, table.categoryId, table.categoryKind],
      foreignColumns: [categories.groupId, categories.id, categories.kind],
    }).onDelete("cascade"),
  ],
);

// 資産の口座。
export const assetAccounts = sqliteTable(
  "asset_accounts",
  {
    id: text("id").primaryKey(),
    groupId: text("group_id")
      .notNull()
      .references(() => groups.id),
    // nullは二人の口座。
    memberId: text("member_id"),
    kind: text("kind", { enum: ASSET_KINDS }).notNull(),
    name: text("name").notNull(),
    // 同じ種類の口座を、作った順に並べる。
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    check(
      "asset_accounts_kind",
      sql`${table.kind} IN ('bank', 'securities', 'pension', 'cash')`,
    ),
    // 月末の金額が、グループの番号と組で口座を参照する。
    unique().on(table.groupId, table.id),
    foreignKey({
      columns: [table.groupId, table.memberId],
      foreignColumns: [memberships.groupId, memberships.id],
    }),
  ],
);

// 口座の月末の金額。月は`YYYY-MM`で持つ。
export const assetBalances = sqliteTable(
  "asset_balances",
  {
    groupId: text("group_id").notNull(),
    accountId: text("account_id").notNull(),
    month: text("month").notNull(),
    amount: integer("amount").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.accountId, table.month] }),
    check("asset_balances_amount", sql`${table.amount} >= 0`),
    foreignKey({
      columns: [table.groupId, table.accountId],
      foreignColumns: [assetAccounts.groupId, assetAccounts.id],
    }).onDelete("cascade"),
    index("asset_balances_group_month").on(table.groupId, table.month),
  ],
);

// 使っていない。使わないバージョンを公開した後に、別のPRで消す。
export const lineLinks = sqliteTable(
  "line_links",
  {
    groupId: text("group_id").primaryKey(),
    // 合言葉を出した人。通知は、この人の権限で記録を読む。
    userId: text("user_id").notNull(),
    // 「開く」で開くURL。末尾に/を付けない。
    appUrl: text("app_url").notNull(),
    // nullは、まだつながっていない。
    lineGroupId: text("line_group_id").unique(),
    // つながった後は、どちらもnull。
    codeHash: text("code_hash").unique(),
    codeExpiresAt: text("code_expires_at"),
  },
  (table) => [
    foreignKey({
      columns: [table.groupId, table.userId],
      foreignColumns: [memberships.groupId, memberships.userId],
    }),
  ],
);
