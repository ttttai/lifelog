CREATE TABLE `line_links` (
	`group_id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`app_url` text NOT NULL,
	`line_group_id` text,
	`code_hash` text,
	`code_expires_at` text,
	FOREIGN KEY (`group_id`,`user_id`) REFERENCES `memberships`(`group_id`,`user_id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `line_links_line_group_id_unique` ON `line_links` (`line_group_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `line_links_code_hash_unique` ON `line_links` (`code_hash`);