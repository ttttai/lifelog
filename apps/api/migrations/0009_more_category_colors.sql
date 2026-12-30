-- カテゴリの色を12色から24色に増やす。すでにあるカテゴリは変えない。
-- 予定、支出、収入、固定費がカテゴリを参照しているので、生成されたSQLを手で直した。
-- 名前を変えずに作り直す理由は、0004_event_categories.sqlに書いた。
PRAGMA defer_foreign_keys=ON;--> statement-breakpoint
CREATE TABLE `__old_categories` AS SELECT `id`, `group_id`, `kind`, `name`, `color`, `sort_order`, `hidden_at` FROM `categories`;--> statement-breakpoint
DROP TABLE `categories`;--> statement-breakpoint
CREATE TABLE `categories` (
	`id` text PRIMARY KEY NOT NULL,
	`group_id` text NOT NULL,
	`kind` text NOT NULL,
	`name` text NOT NULL,
	`color` text NOT NULL,
	`sort_order` integer NOT NULL,
	`hidden_at` text,
	FOREIGN KEY (`group_id`) REFERENCES `groups`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "categories_kind" CHECK("categories"."kind" IN ('event', 'expense', 'income')),
	CONSTRAINT "categories_color" CHECK("categories"."color" IN ('red', 'orange', 'amber', 'lime', 'green', 'teal', 'sky', 'blue', 'violet', 'fuchsia', 'pink', 'slate', 'peach', 'yellow', 'spring', 'mint', 'aqua', 'lavender', 'wine', 'brown', 'olive', 'forest', 'navy', 'charcoal'))
);
--> statement-breakpoint
-- 参照先がそろったかは、この索引で調べるので、入れ直す前に作る。
CREATE UNIQUE INDEX `categories_group_id_id_kind_unique` ON `categories` (`group_id`,`id`,`kind`);--> statement-breakpoint
INSERT INTO `categories` (`id`, `group_id`, `kind`, `name`, `color`, `sort_order`, `hidden_at`) SELECT `id`, `group_id`, `kind`, `name`, `color`, `sort_order`, `hidden_at` FROM `__old_categories`;--> statement-breakpoint
DROP TABLE `__old_categories`;
