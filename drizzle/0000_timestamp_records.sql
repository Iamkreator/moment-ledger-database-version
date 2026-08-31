CREATE TABLE `timestamp_records` (
	`id` text PRIMARY KEY NOT NULL,
	`timestamp` text NOT NULL,
	`event_date` text NOT NULL,
	`minute_of_day` integer NOT NULL,
	`value` integer NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`details` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_timestamp_records_event_date` ON `timestamp_records` (`event_date`);
--> statement-breakpoint
CREATE INDEX `idx_timestamp_records_date_minute` ON `timestamp_records` (`event_date`,`minute_of_day`);
--> statement-breakpoint
CREATE INDEX `idx_timestamp_records_value_timestamp` ON `timestamp_records` (`value`,`timestamp`);
--> statement-breakpoint
PRAGMA optimize;
