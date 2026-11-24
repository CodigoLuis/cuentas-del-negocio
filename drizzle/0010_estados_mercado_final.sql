INSERT OR IGNORE INTO `estado_producto` (`nombre`, `activo`, `creado_en`) VALUES ('Fresco/a', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));--> statement-breakpoint
INSERT OR IGNORE INTO `estado_producto` (`nombre`, `activo`, `creado_en`) VALUES ('Maduro/a', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));--> statement-breakpoint
INSERT OR IGNORE INTO `estado_producto` (`nombre`, `activo`, `creado_en`) VALUES ('Verde', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));--> statement-breakpoint
INSERT OR IGNORE INTO `estado_producto` (`nombre`, `activo`, `creado_en`) VALUES ('Sucio/a', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));--> statement-breakpoint
INSERT OR IGNORE INTO `estado_producto` (`nombre`, `activo`, `creado_en`) VALUES ('Lavado/a', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));--> statement-breakpoint
UPDATE `estado_producto` SET `activo` = 0 WHERE `nombre` IN ('Limpio/a', 'Limpia', 'Seleccionado/a', 'Seleccionada', 'Tierno/a', 'Pintón/a', 'Pasado/a', 'Dañado/a');--> statement-breakpoint
UPDATE `estado_producto` SET `activo` = 1 WHERE `nombre` IN ('Fresco/a', 'Maduro/a', 'Verde', 'Sucio/a', 'Lavado/a');
