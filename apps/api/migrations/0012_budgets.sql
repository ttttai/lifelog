CREATE TABLE `budget_items` (
	`group_id` text NOT NULL,
	`month` text NOT NULL,
	`category_id` text NOT NULL,
	`category_kind` text DEFAULT 'expense' NOT NULL,
	`amount` integer NOT NULL,
	PRIMARY KEY(`group_id`, `month`, `category_id`),
	FOREIGN KEY (`group_id`,`month`) REFERENCES `budgets`(`group_id`,`month`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`group_id`,`category_id`,`category_kind`) REFERENCES `categories`(`group_id`,`id`,`kind`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "budget_items_amount" CHECK("budget_items"."amount" > 0),
	CONSTRAINT "budget_items_category_kind" CHECK("budget_items"."category_kind" = 'expense')
);
--> statement-breakpoint
CREATE TABLE `budgets` (
	`group_id` text NOT NULL,
	`month` text NOT NULL,
	`buffer` integer NOT NULL,
	PRIMARY KEY(`group_id`, `month`),
	FOREIGN KEY (`group_id`) REFERENCES `groups`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "budgets_buffer" CHECK("budgets"."buffer" >= 0)
);
