CREATE TABLE `balance_checkpoints` (
	`id` text PRIMARY KEY NOT NULL,
	`at` text NOT NULL,
	`amount` integer NOT NULL,
	`note` text,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`origin` text NOT NULL,
	CONSTRAINT "balance_checkpoints_amount_check" CHECK(typeof("balance_checkpoints"."amount") = 'integer'),
	CONSTRAINT "balance_checkpoints_origin_check" CHECK("balance_checkpoints"."origin" IN ('web', 'android', 'import'))
);
--> statement-breakpoint
CREATE INDEX `balance_checkpoints_at_idx` ON `balance_checkpoints` (`at`);--> statement-breakpoint
CREATE INDEX `balance_checkpoints_updated_at_idx` ON `balance_checkpoints` (`updated_at`);