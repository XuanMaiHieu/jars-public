CREATE TABLE `asset_prices` (
	`id` text PRIMARY KEY NOT NULL,
	`provider` text NOT NULL,
	`product` text NOT NULL,
	`date` text NOT NULL,
	`buy` integer NOT NULL,
	`sell` integer NOT NULL,
	`fetched_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`origin` text NOT NULL,
	CONSTRAINT "asset_prices_provider_check" CHECK("asset_prices"."provider" IN ('phuquy', 'pnj', 'btmc')),
	CONSTRAINT "asset_prices_product_check" CHECK("asset_prices"."product" IN ('ring', 'sjc')),
	CONSTRAINT "asset_prices_buy_check" CHECK(typeof("asset_prices"."buy") = 'integer' AND "asset_prices"."buy" > 0),
	CONSTRAINT "asset_prices_sell_check" CHECK(typeof("asset_prices"."sell") = 'integer' AND "asset_prices"."sell" > 0),
	CONSTRAINT "asset_prices_origin_check" CHECK("asset_prices"."origin" IN ('web', 'android', 'import'))
);
--> statement-breakpoint
CREATE INDEX `asset_prices_provider_product_date_idx` ON `asset_prices` (`provider`,`product`,`date`);--> statement-breakpoint
CREATE INDEX `asset_prices_updated_at_idx` ON `asset_prices` (`updated_at`);--> statement-breakpoint
CREATE TABLE `investment_entries` (
	`id` text PRIMARY KEY NOT NULL,
	`investment_id` text NOT NULL,
	`kind` text NOT NULL,
	`qty_milli` integer NOT NULL,
	`amount` integer NOT NULL,
	`occurred_at` text NOT NULL,
	`note` text,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`origin` text NOT NULL,
	CONSTRAINT "investment_entries_kind_check" CHECK("investment_entries"."kind" IN ('buy', 'sell')),
	CONSTRAINT "investment_entries_qty_milli_check" CHECK(typeof("investment_entries"."qty_milli") = 'integer' AND "investment_entries"."qty_milli" > 0),
	CONSTRAINT "investment_entries_amount_check" CHECK(typeof("investment_entries"."amount") = 'integer' AND "investment_entries"."amount" > 0),
	CONSTRAINT "investment_entries_origin_check" CHECK("investment_entries"."origin" IN ('web', 'android', 'import'))
);
--> statement-breakpoint
CREATE INDEX `investment_entries_investment_id_idx` ON `investment_entries` (`investment_id`);--> statement-breakpoint
CREATE INDEX `investment_entries_occurred_at_idx` ON `investment_entries` (`occurred_at`);--> statement-breakpoint
CREATE INDEX `investment_entries_updated_at_idx` ON `investment_entries` (`updated_at`);--> statement-breakpoint
CREATE TABLE `investments` (
	`id` text PRIMARY KEY NOT NULL,
	`asset` text NOT NULL,
	`product` text NOT NULL,
	`provider` text NOT NULL,
	`name` text NOT NULL,
	`note` text,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`origin` text NOT NULL,
	CONSTRAINT "investments_asset_check" CHECK("investments"."asset" IN ('gold')),
	CONSTRAINT "investments_product_check" CHECK("investments"."product" IN ('ring', 'sjc')),
	CONSTRAINT "investments_provider_check" CHECK("investments"."provider" IN ('phuquy', 'pnj', 'btmc')),
	CONSTRAINT "investments_origin_check" CHECK("investments"."origin" IN ('web', 'android', 'import'))
);
--> statement-breakpoint
CREATE INDEX `investments_updated_at_idx` ON `investments` (`updated_at`);