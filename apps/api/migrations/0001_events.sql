CREATE TABLE `events` (
	`id` text PRIMARY KEY NOT NULL,
	`group_id` text NOT NULL,
	`member_id` text,
	`title` text NOT NULL,
	`start_date` text NOT NULL,
	`end_date` text NOT NULL,
	`start_time` text,
	`end_time` text,
	`location` text,
	`note` text,
	`recurrence` text DEFAULT 'none' NOT NULL,
	`recurrence_until` text,
	`version` integer DEFAULT 1 NOT NULL,
	FOREIGN KEY (`group_id`) REFERENCES `groups`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`group_id`,`member_id`) REFERENCES `memberships`(`group_id`,`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "events_recurrence" CHECK("events"."recurrence" IN ('none', 'daily', 'weekly', 'monthly', 'yearly')),
	CONSTRAINT "events_date_order" CHECK("events"."end_date" >= "events"."start_date"),
	CONSTRAINT "events_time_pair" CHECK(("events"."start_time" IS NULL) = ("events"."end_time" IS NULL)),
	CONSTRAINT "events_time_order" CHECK("events"."end_date" > "events"."start_date" OR "events"."start_time" IS NULL OR "events"."end_time" > "events"."start_time"),
	CONSTRAINT "events_recurrence_until" CHECK("events"."recurrence_until" IS NULL OR "events"."recurrence_until" >= "events"."start_date")
);
--> statement-breakpoint
CREATE INDEX `events_group_start_date` ON `events` (`group_id`,`start_date`);--> statement-breakpoint
CREATE UNIQUE INDEX `events_group_id_id_unique` ON `events` (`group_id`,`id`);