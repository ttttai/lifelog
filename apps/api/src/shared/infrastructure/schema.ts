import {
  CATEGORY_COLORS,
  CATEGORY_KINDS,
  MEMBER_COLORS,
  RECURRENCES,
} from "@lifelog/domain";
import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  index,
  integer,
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
      sql`${table.color} IN ('red', 'orange', 'amber', 'lime', 'green', 'teal', 'sky', 'blue', 'violet', 'fuchsia', 'pink', 'slate')`,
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
