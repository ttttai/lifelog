CREATE TABLE `fixed_cost_revisions` (
	`id` text PRIMARY KEY NOT NULL,
	`group_id` text NOT NULL,
	`fixed_cost_id` text NOT NULL,
	`effective_month` text NOT NULL,
	`amount` integer NOT NULL,
	`category_id` text NOT NULL,
	`category_kind` text DEFAULT 'expense' NOT NULL,
	`member_id` text NOT NULL,
	`split_method` text NOT NULL,
	`day_of_month` integer NOT NULL,
	FOREIGN KEY (`group_id`,`fixed_cost_id`) REFERENCES `fixed_costs`(`group_id`,`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`group_id`,`category_id`,`category_kind`) REFERENCES `categories`(`group_id`,`id`,`kind`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`group_id`,`member_id`) REFERENCES `memberships`(`group_id`,`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "fixed_cost_revisions_amount" CHECK("fixed_cost_revisions"."amount" > 0),
	CONSTRAINT "fixed_cost_revisions_category_kind" CHECK("fixed_cost_revisions"."category_kind" = 'expense'),
	CONSTRAINT "fixed_cost_revisions_split_method" CHECK("fixed_cost_revisions"."split_method" IN ('single', 'half', 'custom')),
	CONSTRAINT "fixed_cost_revisions_day_of_month" CHECK("fixed_cost_revisions"."day_of_month" BETWEEN 1 AND 31)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `fixed_cost_revisions_fixed_cost_id_effective_month_unique` ON `fixed_cost_revisions` (`fixed_cost_id`,`effective_month`);--> statement-breakpoint
CREATE UNIQUE INDEX `fixed_cost_revisions_group_id_id_unique` ON `fixed_cost_revisions` (`group_id`,`id`);--> statement-breakpoint
CREATE TABLE `fixed_cost_shares` (
	`group_id` text NOT NULL,
	`revision_id` text NOT NULL,
	`member_id` text NOT NULL,
	`amount` integer NOT NULL,
	PRIMARY KEY(`revision_id`, `member_id`),
	FOREIGN KEY (`group_id`,`revision_id`) REFERENCES `fixed_cost_revisions`(`group_id`,`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`group_id`,`member_id`) REFERENCES `memberships`(`group_id`,`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "fixed_cost_shares_amount" CHECK("fixed_cost_shares"."amount" >= 0)
);
--> statement-breakpoint
CREATE TABLE `fixed_costs` (
	`id` text PRIMARY KEY NOT NULL,
	`group_id` text NOT NULL,
	`name` text NOT NULL,
	`end_month` text,
	`version` integer DEFAULT 1 NOT NULL,
	FOREIGN KEY (`group_id`) REFERENCES `groups`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `fixed_costs_group_id_id_unique` ON `fixed_costs` (`group_id`,`id`);