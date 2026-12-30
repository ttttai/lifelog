CREATE TABLE `asset_accounts` (
	`id` text PRIMARY KEY NOT NULL,
	`group_id` text NOT NULL,
	`member_id` text,
	`kind` text NOT NULL,
	`name` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`group_id`) REFERENCES `groups`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`group_id`,`member_id`) REFERENCES `memberships`(`group_id`,`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "asset_accounts_kind" CHECK("asset_accounts"."kind" IN ('bank', 'securities', 'pension', 'cash'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `asset_accounts_group_id_id_unique` ON `asset_accounts` (`group_id`,`id`);--> statement-breakpoint
CREATE TABLE `asset_balances` (
	`group_id` text NOT NULL,
	`account_id` text NOT NULL,
	`month` text NOT NULL,
	`amount` integer NOT NULL,
	PRIMARY KEY(`account_id`, `month`),
	FOREIGN KEY (`group_id`,`account_id`) REFERENCES `asset_accounts`(`group_id`,`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "asset_balances_amount" CHECK("asset_balances"."amount" >= 0)
);
--> statement-breakpoint
CREATE INDEX `asset_balances_group_month` ON `asset_balances` (`group_id`,`month`);