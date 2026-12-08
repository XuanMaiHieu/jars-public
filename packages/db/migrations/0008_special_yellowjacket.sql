ALTER TABLE `jars` ADD `monthly_limit` integer CONSTRAINT `jars_monthly_limit_check` CHECK(`monthly_limit` IS NULL OR (typeof(`monthly_limit`) = 'integer' AND `monthly_limit` > 0));
