CREATE TABLE `abono` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`factura_id` integer NOT NULL,
	`fecha` text NOT NULL,
	`metodo` text NOT NULL,
	`moneda` text NOT NULL,
	`ubicacion_caja` text NOT NULL,
	`monto_bs` real,
	`monto_usd` real NOT NULL,
	`tasa_id` integer,
	`referencia` text,
	`nota` text,
	`anulado` integer DEFAULT false NOT NULL,
	`creado_en` text NOT NULL,
	FOREIGN KEY (`factura_id`) REFERENCES `factura`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`tasa_id`) REFERENCES `tasa_cambio`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_abono_factura` ON `abono` (`factura_id`);--> statement-breakpoint
CREATE TABLE `caja_movimiento` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`negocio_id` integer NOT NULL,
	`fecha` text NOT NULL,
	`moneda` text NOT NULL,
	`ubicacion` text NOT NULL,
	`tipo` text NOT NULL,
	`monto` real NOT NULL,
	`tasa_id` integer,
	`monto_usd_equivalente` real,
	`referencia_tipo` text,
	`referencia_id` integer,
	`nota` text,
	`creado_en` text NOT NULL,
	FOREIGN KEY (`negocio_id`) REFERENCES `negocio`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`tasa_id`) REFERENCES `tasa_cambio`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `conversion_moneda` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`negocio_id` integer NOT NULL,
	`fecha` text NOT NULL,
	`moneda_origen` text NOT NULL,
	`ubicacion_origen` text NOT NULL,
	`moneda_destino` text NOT NULL,
	`ubicacion_destino` text NOT NULL,
	`monto_entrega` real NOT NULL,
	`monto_recibe` real NOT NULL,
	`tasa_id` integer NOT NULL,
	`comision_usd` real DEFAULT 0 NOT NULL,
	`nota` text,
	`creado_en` text NOT NULL,
	FOREIGN KEY (`negocio_id`) REFERENCES `negocio`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`tasa_id`) REFERENCES `tasa_cambio`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `estado_producto` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`nombre` text NOT NULL,
	`activo` integer DEFAULT true NOT NULL,
	`creado_en` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `estado_producto_nombre_unique` ON `estado_producto` (`nombre`);--> statement-breakpoint
CREATE TABLE `factura` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`negocio_id` integer NOT NULL,
	`persona_id` integer NOT NULL,
	`tipo` text NOT NULL,
	`numero_factura` text,
	`fecha_emision` text NOT NULL,
	`fecha_vencimiento` text,
	`tasa_id` integer,
	`total_usd` real NOT NULL,
	`estado` text DEFAULT 'pendiente' NOT NULL,
	`nota` text,
	`creado_en` text NOT NULL,
	FOREIGN KEY (`negocio_id`) REFERENCES `negocio`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`persona_id`) REFERENCES `persona`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`tasa_id`) REFERENCES `tasa_cambio`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_factura_persona` ON `factura` (`persona_id`);--> statement-breakpoint
CREATE INDEX `idx_factura_tipo` ON `factura` (`tipo`);--> statement-breakpoint
CREATE TABLE `factura_item` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`factura_id` integer NOT NULL,
	`producto_base_id` integer NOT NULL,
	`estado_id` integer,
	`cantidad` real NOT NULL,
	`precio_unitario_usd` real NOT NULL,
	`costo_unitario_usd` real NOT NULL,
	`subtotal_usd` real NOT NULL,
	`tasa_id` integer,
	FOREIGN KEY (`factura_id`) REFERENCES `factura`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`producto_base_id`) REFERENCES `producto_base`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`estado_id`) REFERENCES `estado_producto`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`tasa_id`) REFERENCES `tasa_cambio`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `gasto_operativo` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`negocio_id` integer NOT NULL,
	`fecha` text NOT NULL,
	`categoria` text NOT NULL,
	`monto_usd` real NOT NULL,
	`moneda` text NOT NULL,
	`ubicacion_caja` text NOT NULL,
	`tasa_id` integer,
	`monto_bs` real,
	`nota` text,
	`anulado` integer DEFAULT false NOT NULL,
	`creado_en` text NOT NULL,
	FOREIGN KEY (`negocio_id`) REFERENCES `negocio`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`tasa_id`) REFERENCES `tasa_cambio`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `gasto_personal` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`negocio_id` integer NOT NULL,
	`fecha` text NOT NULL,
	`monto_usd` real NOT NULL,
	`moneda` text NOT NULL,
	`ubicacion_caja` text NOT NULL,
	`tasa_id` integer,
	`monto_bs` real,
	`categoria` text,
	`nota` text,
	`anulado` integer DEFAULT false NOT NULL,
	`creado_en` text NOT NULL,
	FOREIGN KEY (`negocio_id`) REFERENCES `negocio`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`tasa_id`) REFERENCES `tasa_cambio`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `lote_consumo` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`factura_item_venta_id` integer NOT NULL,
	`factura_item_compra_id` integer NOT NULL,
	`cantidad` real NOT NULL,
	`costo_unitario_usd` real NOT NULL,
	FOREIGN KEY (`factura_item_venta_id`) REFERENCES `factura_item`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`factura_item_compra_id`) REFERENCES `factura_item`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `merma` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`negocio_id` integer NOT NULL,
	`producto_base_id` integer NOT NULL,
	`estado_id` integer,
	`factura_item_compra_id` integer,
	`cantidad` real NOT NULL,
	`costo_usd` real NOT NULL,
	`motivo` text NOT NULL,
	`fecha` text NOT NULL,
	`anulada` integer DEFAULT false NOT NULL,
	`creado_en` text NOT NULL,
	FOREIGN KEY (`negocio_id`) REFERENCES `negocio`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`producto_base_id`) REFERENCES `producto_base`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`estado_id`) REFERENCES `estado_producto`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`factura_item_compra_id`) REFERENCES `factura_item`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `negocio` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`persona_id` integer NOT NULL,
	`nombre_comercial` text NOT NULL,
	`rif` text,
	`telefono_contacto` text,
	`direccion_fiscal` text,
	`logo_uri` text,
	`control_inventario_activo` integer DEFAULT false NOT NULL,
	`actualizado_en` text NOT NULL,
	FOREIGN KEY (`persona_id`) REFERENCES `persona`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `pedido` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`negocio_id` integer NOT NULL,
	`persona_id` integer NOT NULL,
	`fecha_pedido` text NOT NULL,
	`fecha_entrega_estimada` text,
	`estado` text DEFAULT 'pendiente' NOT NULL,
	`nota` text,
	`creado_en` text NOT NULL,
	FOREIGN KEY (`negocio_id`) REFERENCES `negocio`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`persona_id`) REFERENCES `persona`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `pedido_item` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`pedido_id` integer NOT NULL,
	`producto_base_id` integer NOT NULL,
	`estado_id` integer,
	`cantidad` real NOT NULL,
	`precio_estimado_usd` real,
	`nota` text,
	FOREIGN KEY (`pedido_id`) REFERENCES `pedido`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`producto_base_id`) REFERENCES `producto_base`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`estado_id`) REFERENCES `estado_producto`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `persona` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`nombre` text NOT NULL,
	`documento_id` text,
	`telefono` text,
	`email` text,
	`direccion` text,
	`es_cliente` integer DEFAULT false NOT NULL,
	`es_proveedor` integer DEFAULT false NOT NULL,
	`es_dueno` integer DEFAULT false NOT NULL,
	`activo` integer DEFAULT true NOT NULL,
	`creado_en` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `producto_base` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`nombre` text NOT NULL,
	`categoria` text,
	`unidad_default` text DEFAULT 'kg',
	`activo` integer DEFAULT true NOT NULL,
	`creado_en` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `producto_base_nombre_unique` ON `producto_base` (`nombre`);--> statement-breakpoint
CREATE TABLE `tasa_cambio` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`tasa_bs_usd` real NOT NULL,
	`fuente` text DEFAULT 'manual',
	`registrada_en` text NOT NULL,
	`nota` text
);
--> statement-breakpoint
CREATE INDEX `idx_tasa_fecha` ON `tasa_cambio` (`registrada_en`);