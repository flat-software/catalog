CREATE TABLE `daily_stats` (
	`day` text NOT NULL,
	`app_id` text NOT NULL,
	`installs` integer DEFAULT 0 NOT NULL,
	`updates` integer DEFAULT 0 NOT NULL,
	`window_start` text NOT NULL,
	`window_end` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT `daily_stats_pk` PRIMARY KEY(`day`, `app_id`)
);
--> statement-breakpoint
CREATE TABLE `rollup_watermarks` (
	`day` text PRIMARY KEY,
	`window_start` text NOT NULL,
	`window_end` text NOT NULL,
	`finalized` integer DEFAULT 0 NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_daily_stats_app_day` ON `daily_stats` (`app_id`,`day`);