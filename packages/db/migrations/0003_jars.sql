CREATE TABLE `income_rules` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`category_ids` text DEFAULT '[]' NOT NULL,
	`lines` text NOT NULL,
	`auto_apply` integer DEFAULT 0 NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`origin` text NOT NULL,
	CONSTRAINT "income_rules_auto_apply_check" CHECK(typeof("income_rules"."auto_apply") = 'integer' AND "income_rules"."auto_apply" IN (0, 1)),
	CONSTRAINT "income_rules_origin_check" CHECK("income_rules"."origin" IN ('web', 'android', 'import'))
);
--> statement-breakpoint
CREATE INDEX `income_rules_updated_at_idx` ON `income_rules` (`updated_at`);--> statement-breakpoint
CREATE TABLE `jar_categories` (
	`id` text PRIMARY KEY NOT NULL,
	`category_id` text NOT NULL,
	`jar_id` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`origin` text NOT NULL,
	CONSTRAINT "jar_categories_origin_check" CHECK("jar_categories"."origin" IN ('web', 'android', 'import'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `jar_categories_category_id_unique` ON `jar_categories` (`category_id`);--> statement-breakpoint
CREATE INDEX `jar_categories_jar_id_idx` ON `jar_categories` (`jar_id`);--> statement-breakpoint
CREATE INDEX `jar_categories_updated_at_idx` ON `jar_categories` (`updated_at`);--> statement-breakpoint
CREATE TABLE `jar_entries` (
	`id` text PRIMARY KEY NOT NULL,
	`jar_id` text NOT NULL,
	`kind` text NOT NULL,
	`amount` integer NOT NULL,
	`occurred_at` text NOT NULL,
	`source_tx_id` text,
	`transfer_group` text,
	`note` text,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`origin` text NOT NULL,
	CONSTRAINT "jar_entries_kind_check" CHECK("jar_entries"."kind" IN ('allocate', 'seed', 'transfer', 'release')),
	CONSTRAINT "jar_entries_amount_check" CHECK(typeof("jar_entries"."amount") = 'integer' AND "jar_entries"."amount" <> 0),
	CONSTRAINT "jar_entries_origin_check" CHECK("jar_entries"."origin" IN ('web', 'android', 'import'))
);
--> statement-breakpoint
CREATE INDEX `jar_entries_jar_id_idx` ON `jar_entries` (`jar_id`);--> statement-breakpoint
CREATE INDEX `jar_entries_source_tx_id_idx` ON `jar_entries` (`source_tx_id`);--> statement-breakpoint
CREATE INDEX `jar_entries_occurred_at_idx` ON `jar_entries` (`occurred_at`);--> statement-breakpoint
CREATE INDEX `jar_entries_updated_at_idx` ON `jar_entries` (`updated_at`);--> statement-breakpoint
CREATE TABLE `jar_overrides` (
	`id` text PRIMARY KEY NOT NULL,
	`transaction_id` text NOT NULL,
	`jar_id` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`origin` text NOT NULL,
	CONSTRAINT "jar_overrides_origin_check" CHECK("jar_overrides"."origin" IN ('web', 'android', 'import'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `jar_overrides_transaction_id_unique` ON `jar_overrides` (`transaction_id`);--> statement-breakpoint
CREATE INDEX `jar_overrides_jar_id_idx` ON `jar_overrides` (`jar_id`);--> statement-breakpoint
CREATE INDEX `jar_overrides_updated_at_idx` ON `jar_overrides` (`updated_at`);--> statement-breakpoint
CREATE TABLE `jars` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`icon` text,
	`color` text,
	`kind` text NOT NULL,
	`parent_id` text,
	`start_date` text NOT NULL,
	`target` integer,
	`deadline` text,
	`feed_bps` integer,
	`status` text DEFAULT 'active' NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`origin` text NOT NULL,
	CONSTRAINT "jars_kind_check" CHECK("jars"."kind" IN ('spend', 'saving', 'goal')),
	CONSTRAINT "jars_status_check" CHECK("jars"."status" IN ('active', 'reached', 'closed')),
	CONSTRAINT "jars_target_check" CHECK("jars"."target" IS NULL OR (typeof("jars"."target") = 'integer' AND "jars"."target" > 0)),
	CONSTRAINT "jars_feed_bps_check" CHECK("jars"."feed_bps" IS NULL OR (typeof("jars"."feed_bps") = 'integer' AND "jars"."feed_bps" BETWEEN 0 AND 10000)),
	CONSTRAINT "jars_origin_check" CHECK("jars"."origin" IN ('web', 'android', 'import'))
);
--> statement-breakpoint
CREATE INDEX `jars_updated_at_idx` ON `jars` (`updated_at`);