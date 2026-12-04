PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_asset_prices` (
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
	CONSTRAINT "asset_prices_provider_check" CHECK("__new_asset_prices"."provider" IN ('phuquy', 'pnj', 'btmc', 'ancarat')),
	CONSTRAINT "asset_prices_product_check" CHECK("__new_asset_prices"."product" IN ('ring', 'sjc', 'silver_1l', 'silver_5l', 'silver_10l', 'silver_500g', 'silver_1kg')),
	CONSTRAINT "asset_prices_buy_check" CHECK(typeof("__new_asset_prices"."buy") = 'integer' AND "__new_asset_prices"."buy" > 0),
	CONSTRAINT "asset_prices_sell_check" CHECK(typeof("__new_asset_prices"."sell") = 'integer' AND "__new_asset_prices"."sell" > 0),
	CONSTRAINT "asset_prices_origin_check" CHECK("__new_asset_prices"."origin" IN ('web', 'android', 'import'))
);
--> statement-breakpoint
INSERT INTO `__new_asset_prices`("id", "provider", "product", "date", "buy", "sell", "fetched_at", "updated_at", "deleted_at", "origin") SELECT "id", "provider", "product", "date", "buy", "sell", "fetched_at", "updated_at", "deleted_at", "origin" FROM `asset_prices`;--> statement-breakpoint
DROP TABLE `asset_prices`;--> statement-breakpoint
ALTER TABLE `__new_asset_prices` RENAME TO `asset_prices`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `asset_prices_provider_product_date_idx` ON `asset_prices` (`provider`,`product`,`date`);--> statement-breakpoint
CREATE INDEX `asset_prices_updated_at_idx` ON `asset_prices` (`updated_at`);--> statement-breakpoint
CREATE TABLE `__new_investments` (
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
	CONSTRAINT "investments_asset_check" CHECK("__new_investments"."asset" IN ('gold', 'silver')),
	CONSTRAINT "investments_product_check" CHECK("__new_investments"."product" IN ('ring', 'sjc', 'silver_1l', 'silver_5l', 'silver_10l', 'silver_500g', 'silver_1kg')),
	CONSTRAINT "investments_provider_check" CHECK("__new_investments"."provider" IN ('phuquy', 'pnj', 'btmc', 'ancarat')),
	CONSTRAINT "investments_asset_product_check" CHECK(("__new_investments"."asset" = 'gold' AND "__new_investments"."product" IN ('ring', 'sjc')) OR ("__new_investments"."asset" = 'silver' AND "__new_investments"."product" IN ('silver_1l', 'silver_5l', 'silver_10l', 'silver_500g', 'silver_1kg'))),
	CONSTRAINT "investments_origin_check" CHECK("__new_investments"."origin" IN ('web', 'android', 'import'))
);
--> statement-breakpoint
INSERT INTO `__new_investments`("id", "asset", "product", "provider", "name", "note", "sort_order", "updated_at", "deleted_at", "origin") SELECT "id", "asset", "product", "provider", "name", "note", "sort_order", "updated_at", "deleted_at", "origin" FROM `investments`;--> statement-breakpoint
DROP TABLE `investments`;--> statement-breakpoint
ALTER TABLE `__new_investments` RENAME TO `investments`;--> statement-breakpoint
CREATE INDEX `investments_updated_at_idx` ON `investments` (`updated_at`);