UPDATE `estado_producto` SET `nombre` = 'Limpio/a' WHERE `nombre` = 'Limpia';--> statement-breakpoint
UPDATE `estado_producto` SET `nombre` = 'Sucio/a' WHERE `nombre` = 'Sucia';--> statement-breakpoint
UPDATE `estado_producto` SET `nombre` = 'Seleccionado/a' WHERE `nombre` = 'Seleccionada';--> statement-breakpoint
UPDATE `estado_producto` SET `nombre` = 'Maduro/a' WHERE `nombre` = 'Maduro';--> statement-breakpoint
INSERT OR IGNORE INTO `estado_producto` (`nombre`, `activo`, `creado_en`) VALUES ('Fresco/a', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));--> statement-breakpoint
INSERT OR IGNORE INTO `estado_producto` (`nombre`, `activo`, `creado_en`) VALUES ('Tierno/a', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));--> statement-breakpoint
INSERT OR IGNORE INTO `estado_producto` (`nombre`, `activo`, `creado_en`) VALUES ('Pintón/a', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));--> statement-breakpoint
INSERT OR IGNORE INTO `estado_producto` (`nombre`, `activo`, `creado_en`) VALUES ('Pasado/a', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));--> statement-breakpoint
INSERT OR IGNORE INTO `estado_producto` (`nombre`, `activo`, `creado_en`) VALUES ('Dañado/a', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
