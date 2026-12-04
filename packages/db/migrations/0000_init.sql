CREATE TABLE `categories` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`type` text NOT NULL,
	`icon` text,
	`color` text,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`origin` text NOT NULL,
	CONSTRAINT "categories_type_check" CHECK("categories"."type" IN ('income', 'expense')),
	CONSTRAINT "categories_origin_check" CHECK("categories"."origin" IN ('web', 'android', 'import'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `categories_name_live_unique` ON `categories` (`name`) WHERE "categories"."deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX `categories_updated_at_idx` ON `categories` (`updated_at`);--> statement-breakpoint
CREATE TABLE `meta` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `transactions` (
	`id` text PRIMARY KEY NOT NULL,
	`occurred_at` text NOT NULL,
	`category_id` text NOT NULL,
	`amount` integer NOT NULL,
	`note` text,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`origin` text NOT NULL,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "transactions_amount_check" CHECK(typeof("transactions"."amount") = 'integer' AND "transactions"."amount" > 0),
	CONSTRAINT "transactions_origin_check" CHECK("transactions"."origin" IN ('web', 'android', 'import'))
);
--> statement-breakpoint
CREATE INDEX `transactions_occurred_at_idx` ON `transactions` (`occurred_at`);--> statement-breakpoint
CREATE INDEX `transactions_category_id_idx` ON `transactions` (`category_id`);--> statement-breakpoint
CREATE INDEX `transactions_updated_at_idx` ON `transactions` (`updated_at`);