CREATE TABLE `ajuste_factura` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`factura_id` integer NOT NULL,
	`monto_usd` real NOT NULL,
	`motivo` text NOT NULL,
	`fecha` text NOT NULL,
	`creado_en` text NOT NULL,
	FOREIGN KEY (`factura_id`) REFERENCES `factura`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_ajuste_factura` ON `ajuste_factura` (`factura_id`);
