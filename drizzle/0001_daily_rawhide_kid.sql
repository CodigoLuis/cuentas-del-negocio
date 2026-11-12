ALTER TABLE `factura` ADD `metodo_pago` text;--> statement-breakpoint
UPDATE `factura` SET `metodo_pago` = 'credito' WHERE `tipo` = 'venta' AND `metodo_pago` IS NULL;--> statement-breakpoint
UPDATE `factura` SET `metodo_pago` = 'credito' WHERE `tipo` = 'compra' AND `estado` = 'pendiente' AND `metodo_pago` IS NULL;--> statement-breakpoint
INSERT OR IGNORE INTO `estado_producto` (`nombre`, `activo`, `creado_en`) VALUES ('Verde', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));--> statement-breakpoint
INSERT OR IGNORE INTO `estado_producto` (`nombre`, `activo`, `creado_en`) VALUES ('Maduro', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));