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
	CONSTRAINT "categories_color" CHECK("categories"."color" IN ('red', 'orange', 'amber', 'lime', 'green', 'teal', 'sky', 'blue', 'violet', 'fuchsia', 'pink', 'slate'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `categories_group_id_id_kind_unique` ON `categories` (`group_id`,`id`,`kind`);