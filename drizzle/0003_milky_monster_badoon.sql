CREATE TABLE `categoria_producto` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`nombre` text NOT NULL,
	`activo` integer DEFAULT true NOT NULL,
	`creado_en` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `categoria_producto_nombre_unique` ON `categoria_producto` (`nombre`);--> statement-breakpoint
ALTER TABLE `negocio` ADD `pago_movil_banco` text;--> statement-breakpoint
ALTER TABLE `negocio` ADD `pago_movil_telefono` text;--> statement-breakpoint
ALTER TABLE `negocio` ADD `pago_movil_cedula` text;--> statement-breakpoint
ALTER TABLE `negocio` ADD `pago_movil_titular` text;--> statement-breakpoint
ALTER TABLE `negocio` ADD `transferencia_banco` text;--> statement-breakpoint
ALTER TABLE `negocio` ADD `transferencia_cuenta` text;--> statement-breakpoint
ALTER TABLE `negocio` ADD `transferencia_titular` text;--> statement-breakpoint
ALTER TABLE `negocio` ADD `transferencia_documento` text;--> statement-breakpoint
INSERT OR IGNORE INTO `categoria_producto` (`nombre`, `activo`, `creado_en`) VALUES ('Frutas', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));--> statement-breakpoint
INSERT OR IGNORE INTO `categoria_producto` (`nombre`, `activo`, `creado_en`) VALUES ('Verduras', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));--> statement-breakpoint
INSERT OR IGNORE INTO `categoria_producto` (`nombre`, `activo`, `creado_en`) VALUES ('Tubérculos', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));--> statement-breakpoint
INSERT OR IGNORE INTO `categoria_producto` (`nombre`, `activo`, `creado_en`) VALUES ('Granos', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));--> statement-breakpoint
INSERT OR IGNORE INTO `categoria_producto` (`nombre`, `activo`, `creado_en`) VALUES ('Lácteos', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));--> statement-breakpoint
INSERT OR IGNORE INTO `categoria_producto` (`nombre`, `activo`, `creado_en`) VALUES ('Carnes', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));--> statement-breakpoint
INSERT OR IGNORE INTO `categoria_producto` (`nombre`, `activo`, `creado_en`) VALUES ('Charcutería', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));--> statement-breakpoint
INSERT OR IGNORE INTO `categoria_producto` (`nombre`, `activo`, `creado_en`) VALUES ('Bebidas', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));--> statement-breakpoint
INSERT OR IGNORE INTO `categoria_producto` (`nombre`, `activo`, `creado_en`) VALUES ('Limpieza', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));--> statement-breakpoint
INSERT OR IGNORE INTO `categoria_producto` (`nombre`, `activo`, `creado_en`) VALUES ('Otros', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));