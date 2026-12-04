ALTER TABLE `jars` ADD `feed_monthly` integer CONSTRAINT `jars_feed_monthly_check` CHECK(`feed_monthly` IS NULL OR (typeof(`feed_monthly`) = 'integer' AND `feed_monthly` > 0));
