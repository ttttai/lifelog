import { MEMBER_COLORS } from "@lifelog/domain";
import { sqliteTable, text, unique } from "drizzle-orm/sqlite-core";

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
