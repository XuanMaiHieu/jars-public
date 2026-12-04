CREATE TABLE `goal_cycle_marks` (
	`id` text PRIMARY KEY NOT NULL,
	`jar_id` text NOT NULL,
	`cycle_start` text NOT NULL,
	`cycle_deadline` text NOT NULL,
	`kind` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`origin` text NOT NULL,
	CONSTRAINT "goal_cycle_marks_kind_check" CHECK("goal_cycle_marks"."kind" IN ('skip')),
	CONSTRAINT "goal_cycle_marks_dates_check" CHECK("goal_cycle_marks"."cycle_start" GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]' AND "goal_cycle_marks"."cycle_deadline" GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]' AND "goal_cycle_marks"."cycle_deadline" >= "goal_cycle_marks"."cycle_start"),
	CONSTRAINT "goal_cycle_marks_origin_check" CHECK("goal_cycle_marks"."origin" IN ('web', 'android', 'import'))
);
--> statement-breakpoint
CREATE INDEX `goal_cycle_marks_jar_id_idx` ON `goal_cycle_marks` (`jar_id`);--> statement-breakpoint
CREATE INDEX `goal_cycle_marks_updated_at_idx` ON `goal_cycle_marks` (`updated_at`);--> statement-breakpoint
CREATE TABLE `jar_bill_marks` (
	`id` text PRIMARY KEY NOT NULL,
	`bill_id` text NOT NULL,
	`month` text NOT NULL,
	`kind` text NOT NULL,
	`transaction_id` text,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`origin` text NOT NULL,
	CONSTRAINT "jar_bill_marks_kind_check" CHECK("jar_bill_marks"."kind" IN ('paid', 'skip')),
	CONSTRAINT "jar_bill_marks_tx_check" CHECK(("jar_bill_marks"."kind" = 'paid') = ("jar_bill_marks"."transaction_id" IS NOT NULL)),
	CONSTRAINT "jar_bill_marks_month_check" CHECK("jar_bill_marks"."month" GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]'),
	CONSTRAINT "jar_bill_marks_origin_check" CHECK("jar_bill_marks"."origin" IN ('web', 'android', 'import'))
);
--> statement-breakpoint
CREATE INDEX `jar_bill_marks_bill_month_idx` ON `jar_bill_marks` (`bill_id`,`month`);--> statement-breakpoint
CREATE INDEX `jar_bill_marks_transaction_id_idx` ON `jar_bill_marks` (`transaction_id`);--> statement-breakpoint
CREATE INDEX `jar_bill_marks_updated_at_idx` ON `jar_bill_marks` (`updated_at`);--> statement-breakpoint
CREATE TABLE `jar_bills` (
	`id` text PRIMARY KEY NOT NULL,
	`jar_id` text NOT NULL,
	`name` text NOT NULL,
	`amount` integer NOT NULL,
	`due_day` integer NOT NULL,
	`category_id` text,
	`start_month` text NOT NULL,
	`end_month` text,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`origin` text NOT NULL,
	CONSTRAINT "jar_bills_amount_check" CHECK(typeof("jar_bills"."amount") = 'integer' AND "jar_bills"."amount" > 0),
	CONSTRAINT "jar_bills_due_day_check" CHECK(typeof("jar_bills"."due_day") = 'integer' AND "jar_bills"."due_day" BETWEEN 1 AND 31),
	CONSTRAINT "jar_bills_months_check" CHECK("jar_bills"."start_month" GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]' AND ("jar_bills"."end_month" IS NULL OR ("jar_bills"."end_month" GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]' AND "jar_bills"."end_month" >= "jar_bills"."start_month"))),
	CONSTRAINT "jar_bills_origin_check" CHECK("jar_bills"."origin" IN ('web', 'android', 'import'))
);
--> statement-breakpoint
CREATE INDEX `jar_bills_jar_id_idx` ON `jar_bills` (`jar_id`);--> statement-breakpoint
CREATE INDEX `jar_bills_updated_at_idx` ON `jar_bills` (`updated_at`);--> statement-breakpoint
ALTER TABLE `jars` ADD `renew_months` integer CONSTRAINT `jars_renew_months_check` CHECK(`renew_months` IS NULL OR (typeof(`renew_months`) = 'integer' AND `renew_months` BETWEEN 1 AND 36));--> statement-breakpoint
ALTER TABLE `jars` ADD `cycle_start` text;