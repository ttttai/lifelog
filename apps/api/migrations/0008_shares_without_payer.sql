-- 支出の「払った人」をなくし、誰の分かは負担額だけで表すようにする。金額と負担額は変えない。
-- 生成されたSQLを手で直した。D1はマイグレーションでも外部キーを確かめるので、支出の表を
-- 消すと、ON DELETE CASCADEで負担額も消える。先に写しておき、表を作り直してから戻す。
PRAGMA defer_foreign_keys=ON;--> statement-breakpoint
CREATE TABLE `__old_transactions` AS SELECT `id`, `group_id`, `kind`, CASE WHEN `kind` = 'income' THEN `member_id` END AS `member_id`, `category_id`, `amount`, `date`, `split_method`, `note`, `created_at`, `version` FROM `transactions`;--> statement-breakpoint
CREATE TABLE `__old_transaction_shares` AS SELECT `group_id`, `transaction_id`, `member_id`, `amount` FROM `transaction_shares`;--> statement-breakpoint
DELETE FROM `transaction_shares`;--> statement-breakpoint
DROP TABLE `transactions`;--> statement-breakpoint
CREATE TABLE `transactions` (
	`id` text PRIMARY KEY NOT NULL,
	`group_id` text NOT NULL,
	`kind` text NOT NULL,
	`member_id` text,
	`category_id` text NOT NULL,
	`amount` integer NOT NULL,
	`date` text NOT NULL,
	`split_method` text,
	`note` text,
	`created_at` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	FOREIGN KEY (`group_id`) REFERENCES `groups`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`group_id`,`member_id`) REFERENCES `memberships`(`group_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`group_id`,`category_id`,`kind`) REFERENCES `categories`(`group_id`,`id`,`kind`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "transactions_kind" CHECK("transactions"."kind" IN ('expense', 'income')),
	CONSTRAINT "transactions_amount" CHECK("transactions"."amount" > 0),
	CONSTRAINT "transactions_split_method" CHECK("transactions"."split_method" IN ('single', 'half', 'custom')),
	CONSTRAINT "transactions_split_of_expense" CHECK(("transactions"."kind" = 'expense') = ("transactions"."split_method" IS NOT NULL)),
	CONSTRAINT "transactions_member_of_income" CHECK(("transactions"."kind" = 'income') = ("transactions"."member_id" IS NOT NULL))
);
--> statement-breakpoint
CREATE INDEX `transactions_group_date` ON `transactions` (`group_id`,`date`);--> statement-breakpoint
CREATE UNIQUE INDEX `transactions_group_id_id_unique` ON `transactions` (`group_id`,`id`);--> statement-breakpoint
INSERT INTO `transactions` (`id`, `group_id`, `kind`, `member_id`, `category_id`, `amount`, `date`, `split_method`, `note`, `created_at`, `version`) SELECT `id`, `group_id`, `kind`, `member_id`, `category_id`, `amount`, `date`, `split_method`, `note`, `created_at`, `version` FROM `__old_transactions`;--> statement-breakpoint
INSERT INTO `transaction_shares` (`group_id`, `transaction_id`, `member_id`, `amount`) SELECT `group_id`, `transaction_id`, `member_id`, `amount` FROM `__old_transaction_shares`;--> statement-breakpoint
DROP TABLE `__old_transactions`;--> statement-breakpoint
DROP TABLE `__old_transaction_shares`;--> statement-breakpoint
CREATE TABLE `__old_fixed_cost_revisions` AS SELECT `id`, `group_id`, `fixed_cost_id`, `effective_month`, `amount`, `category_id`, `category_kind`, `split_method`, `day_of_month` FROM `fixed_cost_revisions`;--> statement-breakpoint
CREATE TABLE `__old_fixed_cost_shares` AS SELECT `group_id`, `revision_id`, `member_id`, `amount` FROM `fixed_cost_shares`;--> statement-breakpoint
DELETE FROM `fixed_cost_shares`;--> statement-breakpoint
DROP TABLE `fixed_cost_revisions`;--> statement-breakpoint
CREATE TABLE `fixed_cost_revisions` (
	`id` text PRIMARY KEY NOT NULL,
	`group_id` text NOT NULL,
	`fixed_cost_id` text NOT NULL,
	`effective_month` text NOT NULL,
	`amount` integer NOT NULL,
	`category_id` text NOT NULL,
	`category_kind` text DEFAULT 'expense' NOT NULL,
	`split_method` text NOT NULL,
	`day_of_month` integer NOT NULL,
	FOREIGN KEY (`group_id`,`fixed_cost_id`) REFERENCES `fixed_costs`(`group_id`,`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`group_id`,`category_id`,`category_kind`) REFERENCES `categories`(`group_id`,`id`,`kind`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "fixed_cost_revisions_amount" CHECK("fixed_cost_revisions"."amount" > 0),
	CONSTRAINT "fixed_cost_revisions_category_kind" CHECK("fixed_cost_revisions"."category_kind" = 'expense'),
	CONSTRAINT "fixed_cost_revisions_split_method" CHECK("fixed_cost_revisions"."split_method" IN ('single', 'half', 'custom')),
	CONSTRAINT "fixed_cost_revisions_day_of_month" CHECK("fixed_cost_revisions"."day_of_month" BETWEEN 1 AND 31)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `fixed_cost_revisions_fixed_cost_id_effective_month_unique` ON `fixed_cost_revisions` (`fixed_cost_id`,`effective_month`);--> statement-breakpoint
CREATE UNIQUE INDEX `fixed_cost_revisions_group_id_id_unique` ON `fixed_cost_revisions` (`group_id`,`id`);--> statement-breakpoint
INSERT INTO `fixed_cost_revisions` (`id`, `group_id`, `fixed_cost_id`, `effective_month`, `amount`, `category_id`, `category_kind`, `split_method`, `day_of_month`) SELECT `id`, `group_id`, `fixed_cost_id`, `effective_month`, `amount`, `category_id`, `category_kind`, `split_method`, `day_of_month` FROM `__old_fixed_cost_revisions`;--> statement-breakpoint
INSERT INTO `fixed_cost_shares` (`group_id`, `revision_id`, `member_id`, `amount`) SELECT `group_id`, `revision_id`, `member_id`, `amount` FROM `__old_fixed_cost_shares`;--> statement-breakpoint
DROP TABLE `__old_fixed_cost_revisions`;--> statement-breakpoint
DROP TABLE `__old_fixed_cost_shares`;
