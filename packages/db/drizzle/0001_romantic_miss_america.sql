CREATE TABLE `external_services` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`base_url` text NOT NULL,
	`real_api_key` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `proxy_tokens` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`service_id` integer NOT NULL,
	`token_value` text NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	FOREIGN KEY (`service_id`) REFERENCES `external_services`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `proxy_tokens_token_value_unique` ON `proxy_tokens` (`token_value`);--> statement-breakpoint
CREATE TABLE `usage_logs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`token_id` integer NOT NULL,
	`request_time` integer NOT NULL,
	`endpoint` text NOT NULL,
	`status_code` integer NOT NULL,
	FOREIGN KEY (`token_id`) REFERENCES `proxy_tokens`(`id`) ON UPDATE no action ON DELETE no action
);
