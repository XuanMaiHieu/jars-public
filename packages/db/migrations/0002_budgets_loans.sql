CREATE TABLE `budget_amounts` (
	`id` text PRIMARY KEY NOT NULL,
	`budget_id` text NOT NULL,
	`effective_from` text NOT NULL,
	`amount` integer NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`origin` text NOT NULL,
	CONSTRAINT "budget_amounts_amount_check" CHECK(typeof("budget_amounts"."amount") = 'integer' AND "budget_amounts"."amount" > 0),
	CONSTRAINT "budget_amounts_origin_check" CHECK("budget_amounts"."origin" IN ('web', 'android', 'import'))
);
--> statement-breakpoint
CREATE INDEX `budget_amounts_budget_effective_idx` ON `budget_amounts` (`budget_id`,`effective_from`);--> statement-breakpoint
CREATE INDEX `budget_amounts_updated_at_idx` ON `budget_amounts` (`updated_at`);--> statement-breakpoint
CREATE TABLE `budgets` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`icon` text,
	`color` text,
	`period` text NOT NULL,
	`scope` text NOT NULL,
	`category_ids` text DEFAULT '[]' NOT NULL,
	`start_date` text NOT NULL,
	`end_date` text,
	`rollover` text DEFAULT 'none' NOT NULL,
	`alert_pct` integer DEFAULT 80 NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`origin` text NOT NULL,
	CONSTRAINT "budgets_period_check" CHECK("budgets"."period" IN ('week', 'month', 'year', 'custom')),
	CONSTRAINT "budgets_scope_check" CHECK("budgets"."scope" IN ('all', 'include', 'exclude')),
	CONSTRAINT "budgets_rollover_check" CHECK("budgets"."rollover" IN ('none', 'surplus', 'both')),
	CONSTRAINT "budgets_alert_pct_check" CHECK(typeof("budgets"."alert_pct") = 'integer' AND "budgets"."alert_pct" BETWEEN 1 AND 100),
	CONSTRAINT "budgets_origin_check" CHECK("budgets"."origin" IN ('web', 'android', 'import'))
);
--> statement-breakpoint
CREATE INDEX `budgets_updated_at_idx` ON `budgets` (`updated_at`);--> statement-breakpoint
CREATE TABLE `loan_entries` (
	`id` text PRIMARY KEY NOT NULL,
	`loan_id` text NOT NULL,
	`kind` text NOT NULL,
	`amount` integer NOT NULL,
	`occurred_at` text NOT NULL,
	`note` text,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`origin` text NOT NULL,
	CONSTRAINT "loan_entries_kind_check" CHECK("loan_entries"."kind" IN ('principal', 'repayment', 'forgive')),
	CONSTRAINT "loan_entries_amount_check" CHECK(typeof("loan_entries"."amount") = 'integer' AND "loan_entries"."amount" > 0),
	CONSTRAINT "loan_entries_origin_check" CHECK("loan_entries"."origin" IN ('web', 'android', 'import'))
);
--> statement-breakpoint
CREATE INDEX `loan_entries_loan_id_idx` ON `loan_entries` (`loan_id`);--> statement-breakpoint
CREATE INDEX `loan_entries_occurred_at_idx` ON `loan_entries` (`occurred_at`);--> statement-breakpoint
CREATE INDEX `loan_entries_updated_at_idx` ON `loan_entries` (`updated_at`);--> statement-breakpoint
CREATE TABLE `loans` (
	`id` text PRIMARY KEY NOT NULL,
	`direction` text NOT NULL,
	`person` text NOT NULL,
	`note` text,
	`due_date` text,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`origin` text NOT NULL,
	CONSTRAINT "loans_direction_check" CHECK("loans"."direction" IN ('lend', 'borrow')),
	CONSTRAINT "loans_origin_check" CHECK("loans"."origin" IN ('web', 'android', 'import'))
);
--> statement-breakpoint
CREATE INDEX `loans_updated_at_idx` ON `loans` (`updated_at`);