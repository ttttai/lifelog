-- todosがeventsを参照しているので、生成されたSQLを手で直した。
-- D1はマイグレーションでも外部キーを確かめ、foreign_keysは切れないので、確認を最後まで遅らせる。
-- 新しい表の名前を変える方法では、eventsを消したときに数えた違反が残り、最後に失敗する。
-- 同じ名前で作り直して入れ直すと、todosの参照先がそろい、違反がなくなったと数えられる。
PRAGMA defer_foreign_keys=ON;--> statement-breakpoint
CREATE TABLE `__old_events` AS SELECT `id`, `group_id`, `member_id`, `title`, `start_date`, `end_date`, `start_time`, `end_time`, `location`, `note`, `recurrence`, `recurrence_until`, `version` FROM `events`;--> statement-breakpoint
DROP TABLE `events`;--> statement-breakpoint
CREATE TABLE `events` (
	`id` text PRIMARY KEY NOT NULL,
	`group_id` text NOT NULL,
	`member_id` text,
	`category_id` text,
	`category_kind` text DEFAULT 'event' NOT NULL,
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
	FOREIGN KEY (`group_id`,`category_id`,`category_kind`) REFERENCES `categories`(`group_id`,`id`,`kind`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "events_recurrence" CHECK("events"."recurrence" IN ('none', 'daily', 'weekly', 'monthly', 'yearly')),
	CONSTRAINT "events_date_order" CHECK("events"."end_date" >= "events"."start_date"),
	CONSTRAINT "events_time_pair" CHECK(("events"."start_time" IS NULL) = ("events"."end_time" IS NULL)),
	CONSTRAINT "events_time_order" CHECK("events"."end_date" > "events"."start_date" OR "events"."start_time" IS NULL OR "events"."end_time" > "events"."start_time"),
	CONSTRAINT "events_recurrence_until" CHECK("events"."recurrence_until" IS NULL OR "events"."recurrence_until" >= "events"."start_date"),
	CONSTRAINT "events_category_kind" CHECK("events"."category_kind" = 'event')
);
--> statement-breakpoint
-- todosの参照先がそろったかは、この索引で調べるので、入れ直す前に作る。
CREATE UNIQUE INDEX `events_group_id_id_unique` ON `events` (`group_id`,`id`);--> statement-breakpoint
CREATE INDEX `events_group_start_date` ON `events` (`group_id`,`start_date`);--> statement-breakpoint
INSERT INTO `events` (`id`, `group_id`, `member_id`, `title`, `start_date`, `end_date`, `start_time`, `end_time`, `location`, `note`, `recurrence`, `recurrence_until`, `version`) SELECT `id`, `group_id`, `member_id`, `title`, `start_date`, `end_date`, `start_time`, `end_time`, `location`, `note`, `recurrence`, `recurrence_until`, `version` FROM `__old_events`;--> statement-breakpoint
DROP TABLE `__old_events`;