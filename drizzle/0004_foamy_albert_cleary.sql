CREATE INDEX `idx_abono_factura_anulado` ON `abono` (`factura_id`,`anulado`);--> statement-breakpoint
CREATE INDEX `idx_caja_negocio_fecha` ON `caja_movimiento` (`negocio_id`,`fecha`);--> statement-breakpoint
CREATE INDEX `idx_caja_bolsillo` ON `caja_movimiento` (`negocio_id`,`moneda`,`ubicacion`);--> statement-breakpoint
CREATE INDEX `idx_conversion_negocio_fecha` ON `conversion_moneda` (`negocio_id`,`fecha`);--> statement-breakpoint
CREATE INDEX `idx_factura_negocio_tipo_fecha` ON `factura` (`negocio_id`,`tipo`,`fecha_emision`);--> statement-breakpoint
CREATE INDEX `idx_factura_item_factura` ON `factura_item` (`factura_id`);--> statement-breakpoint
CREATE INDEX `idx_factura_item_producto` ON `factura_item` (`producto_base_id`);--> statement-breakpoint
CREATE INDEX `idx_gasto_operativo_negocio_fecha` ON `gasto_operativo` (`negocio_id`,`fecha`,`anulado`);--> statement-breakpoint
CREATE INDEX `idx_gasto_personal_negocio_fecha` ON `gasto_personal` (`negocio_id`,`fecha`,`anulado`);--> statement-breakpoint
CREATE INDEX `idx_lote_venta` ON `lote_consumo` (`factura_item_venta_id`);--> statement-breakpoint
CREATE INDEX `idx_lote_compra` ON `lote_consumo` (`factura_item_compra_id`);--> statement-breakpoint
CREATE INDEX `idx_merma_negocio_fecha` ON `merma` (`negocio_id`,`fecha`);--> statement-breakpoint
CREATE INDEX `idx_merma_producto_anulada` ON `merma` (`producto_base_id`,`anulada`);--> statement-breakpoint
CREATE INDEX `idx_merma_compra_item` ON `merma` (`factura_item_compra_id`);--> statement-breakpoint
CREATE INDEX `idx_pedido_negocio_fecha` ON `pedido` (`negocio_id`,`fecha_pedido`);--> statement-breakpoint
CREATE INDEX `idx_pedido_persona` ON `pedido` (`persona_id`);--> statement-breakpoint
CREATE INDEX `idx_pedido_item_pedido` ON `pedido_item` (`pedido_id`);