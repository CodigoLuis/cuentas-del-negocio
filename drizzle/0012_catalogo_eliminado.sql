ALTER TABLE `producto_base` ADD `eliminado` integer DEFAULT 0 NOT NULL;
ALTER TABLE `estado_producto` ADD `eliminado` integer DEFAULT 0 NOT NULL;
ALTER TABLE `categoria_producto` ADD `eliminado` integer DEFAULT 0 NOT NULL;
