CREATE TABLE `todos` (
	`id` text PRIMARY KEY NOT NULL,
	`group_id` text NOT NULL,
	`event_id` text,
	`member_id` text,
	`title` text NOT NULL,
	`due_date` text,
	`note` text,
	`completed_at` text,
	`version` integer DEFAULT 1 NOT NULL,
	FOREIGN KEY (`group_id`) REFERENCES `groups`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`group_id`,`event_id`) REFERENCES `events`(`group_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`group_id`,`member_id`) REFERENCES `memberships`(`group_id`,`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `todos_group_due_date` ON `todos` (`group_id`,`due_date`);--> statement-breakpoint
CREATE INDEX `todos_group_event` ON `todos` (`group_id`,`event_id`);