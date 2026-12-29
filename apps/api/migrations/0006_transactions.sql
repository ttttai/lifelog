CREATE TABLE `transaction_shares` (
	`group_id` text NOT NULL,
	`transaction_id` text NOT NULL,
	`member_id` text NOT NULL,
	`amount` integer NOT NULL,
	PRIMARY KEY(`transaction_id`, `member_id`),
	FOREIGN KEY (`group_id`,`transaction_id`) REFERENCES `transactions`(`group_id`,`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`group_id`,`member_id`) REFERENCES `memberships`(`group_id`,`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "transaction_shares_amount" CHECK("transaction_shares"."amount" >= 0)
);
--> statement-breakpoint
CREATE TABLE `transactions` (
	`id` text PRIMARY KEY NOT NULL,
	`group_id` text NOT NULL,
	`kind` text NOT NULL,
	`member_id` text NOT NULL,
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
	CONSTRAINT "transactions_split_of_expense" CHECK(("transactions"."kind" = 'expense') = ("transactions"."split_method" IS NOT NULL))
);
--> statement-breakpoint
CREATE INDEX `transactions_group_date` ON `transactions` (`group_id`,`date`);--> statement-breakpoint
CREATE UNIQUE INDEX `transactions_group_id_id_unique` ON `transactions` (`group_id`,`id`);