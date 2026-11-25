import { sqliteTable, integer, text, real, index } from 'drizzle-orm/sqlite-core';

// ============================================
// 1. PERSONAS Y NEGOCIO
// ============================================
export const persona = sqliteTable('persona', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  nombre: text('nombre').notNull(),
  documentoId: text('documento_id'),
  telefono: text('telefono'),
  email: text('email'),
  direccion: text('direccion'),
  esCliente: integer('es_cliente', { mode: 'boolean' }).notNull().default(false),
  esProveedor: integer('es_proveedor', { mode: 'boolean' }).notNull().default(false),
  esDueno: integer('es_dueno', { mode: 'boolean' }).notNull().default(false),
  activo: integer('activo', { mode: 'boolean' }).notNull().default(true),
  creadoEn: text('creado_en').notNull(),
});

export const negocio = sqliteTable('negocio', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  personaId: integer('persona_id')
    .notNull()
    .references(() => persona.id),
  nombreComercial: text('nombre_comercial').notNull(),
  rif: text('rif'),
  telefonoContacto: text('telefono_contacto'),
  direccionFiscal: text('direccion_fiscal'),
  logoUri: text('logo_uri'),
  controlInventarioActivo: integer('control_inventario_activo', { mode: 'boolean' })
    .notNull()
    .default(false),
  pagoMovilBanco: text('pago_movil_banco'),
  pagoMovilTelefono: text('pago_movil_telefono'),
  pagoMovilCedula: text('pago_movil_cedula'),
  pagoMovilTitular: text('pago_movil_titular'),
  transferenciaBanco: text('transferencia_banco'),
  transferenciaCuenta: text('transferencia_cuenta'),
  transferenciaTitular: text('transferencia_titular'),
  transferenciaDocumento: text('transferencia_documento'),
  actualizadoEn: text('actualizado_en').notNull(),
});

// ============================================
// 2. TASA DE CAMBIO
// ============================================
export const tasaCambio = sqliteTable(
  'tasa_cambio',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    tasaBsUsd: real('tasa_bs_usd').notNull(),
    fuente: text('fuente').default('manual'),
    registradaEn: text('registrada_en').notNull(),
    nota: text('nota'),
  },
  (table) => ({
    fechaIdx: index('idx_tasa_fecha').on(table.registradaEn),
  })
);

// ============================================
// 3. PRODUCTOS
// ============================================
export const productoBase = sqliteTable('producto_base', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  nombre: text('nombre').notNull().unique(),
  categoria: text('categoria'),
  unidadDefault: text('unidad_default').default('kg'),
  activo: integer('activo', { mode: 'boolean' }).notNull().default(true),
  eliminado: integer('eliminado', { mode: 'boolean' }).notNull().default(false),
  creadoEn: text('creado_en').notNull(),
});

export const estadoProducto = sqliteTable('estado_producto', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  nombre: text('nombre').notNull().unique(),
  activo: integer('activo', { mode: 'boolean' }).notNull().default(true),
  eliminado: integer('eliminado', { mode: 'boolean' }).notNull().default(false),
  creadoEn: text('creado_en').notNull(),
});

export const categoriaProducto = sqliteTable('categoria_producto', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  nombre: text('nombre').notNull().unique(),
  activo: integer('activo', { mode: 'boolean' }).notNull().default(true),
  eliminado: integer('eliminado', { mode: 'boolean' }).notNull().default(false),
  creadoEn: text('creado_en').notNull(),
});

// ============================================
// 4. FACTURAS (VENTAS Y COMPRAS)
// ============================================
export const factura = sqliteTable(
  'factura',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    negocioId: integer('negocio_id')
      .notNull()
      .references(() => negocio.id),
    personaId: integer('persona_id')
      .notNull()
      .references(() => persona.id),
    tipo: text('tipo').notNull(), // 'venta' o 'compra'
    numeroFactura: text('numero_factura'),
    fechaEmision: text('fecha_emision').notNull(),
    fechaVencimiento: text('fecha_vencimiento'),
    tasaId: integer('tasa_id').references(() => tasaCambio.id),
    /** Tasa exacta usada en esta factura. Puede diferir de la tasa global. */
    tasaBsUsd: real('tasa_bs_usd'),
    totalUsd: real('total_usd').notNull(),
    estado: text('estado').notNull().default('pendiente'), // pendiente, pagada, anulada
    metodoPago: text('metodo_pago'), // credito, efectivo_bs, efectivo_usd, transferencia
    nota: text('nota'),
    creadoEn: text('creado_en').notNull(),
  },
  (table) => ({
    personaIdx: index('idx_factura_persona').on(table.personaId),
    tipoIdx: index('idx_factura_tipo').on(table.tipo),
    negocioTipoFechaIdx: index('idx_factura_negocio_tipo_fecha').on(
      table.negocioId,
      table.tipo,
      table.fechaEmision
    ),
  })
);

export const facturaItem = sqliteTable(
  'factura_item',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    facturaId: integer('factura_id')
      .notNull()
      .references(() => factura.id, { onDelete: 'cascade' }),
    productoBaseId: integer('producto_base_id')
      .notNull()
      .references(() => productoBase.id),
    estadoId: integer('estado_id').references(() => estadoProducto.id),
    cantidad: real('cantidad').notNull(),
    precioUnitarioUsd: real('precio_unitario_usd').notNull(),
    costoUnitarioUsd: real('costo_unitario_usd').notNull(),
    subtotalUsd: real('subtotal_usd').notNull(),
    tasaId: integer('tasa_id').references(() => tasaCambio.id),
  },
  (table) => ({
    facturaIdx: index('idx_factura_item_factura').on(table.facturaId),
    productoIdx: index('idx_factura_item_producto').on(table.productoBaseId),
  })
);

// ============================================
// 5. RASTREO FIFO
// ============================================
export const loteConsumo = sqliteTable(
  'lote_consumo',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    facturaItemVentaId: integer('factura_item_venta_id')
      .notNull()
      .references(() => facturaItem.id, { onDelete: 'cascade' }),
    facturaItemCompraId: integer('factura_item_compra_id')
      .notNull()
      .references(() => facturaItem.id),
    cantidad: real('cantidad').notNull(),
    costoUnitarioUsd: real('costo_unitario_usd').notNull(),
  },
  (table) => ({
    ventaIdx: index('idx_lote_venta').on(table.facturaItemVentaId),
    compraIdx: index('idx_lote_compra').on(table.facturaItemCompraId),
  })
);

// ============================================
// 6. ABONOS Y PAGOS
// ============================================
export const abono = sqliteTable(
  'abono',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    facturaId: integer('factura_id')
      .notNull()
      .references(() => factura.id),
    fecha: text('fecha').notNull(),
    metodo: text('metodo').notNull(), // efectivo, transferencia, divisas
    moneda: text('moneda').notNull(), // USD, VES
    ubicacionCaja: text('ubicacion_caja').notNull(), // efectivo, banco, divisas
    montoBs: real('monto_bs'),
    montoUsd: real('monto_usd').notNull(),
    tasaId: integer('tasa_id').references(() => tasaCambio.id),
    /** Tasa exacta aplicada al abono o pago. */
    tasaBsUsd: real('tasa_bs_usd'),
    referencia: text('referencia'),
    nota: text('nota'),
    /** Identificador del lote cuando se cargan varios pagos de una vez. */
    grupoPago: text('grupo_pago'),
    anulado: integer('anulado', { mode: 'boolean' }).notNull().default(false),
    creadoEn: text('creado_en').notNull(),
  },
  (table) => ({
    facturaIdx: index('idx_abono_factura').on(table.facturaId),
    facturaAnuladoIdx: index('idx_abono_factura_anulado').on(table.facturaId, table.anulado),
  })
);

// ============================================
// 6b. AJUSTES DE FACTURA
// ============================================
export const ajusteFactura = sqliteTable(
  'ajuste_factura',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    facturaId: integer('factura_id')
      .notNull()
      .references(() => factura.id),
    montoUsd: real('monto_usd').notNull(),
    motivo: text('motivo').notNull(),
    fecha: text('fecha').notNull(),
    creadoEn: text('creado_en').notNull(),
  },
  (table) => ({
    facturaIdx: index('idx_ajuste_factura').on(table.facturaId),
  })
);

// ============================================
// 7. PEDIDOS
// ============================================
export const pedido = sqliteTable(
  'pedido',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    negocioId: integer('negocio_id')
      .notNull()
      .references(() => negocio.id),
    personaId: integer('persona_id')
      .notNull()
      .references(() => persona.id),
    fechaPedido: text('fecha_pedido').notNull(),
    fechaEntregaEstimada: text('fecha_entrega_estimada'),
    estado: text('estado').notNull().default('pendiente'), // pendiente, entregado, cancelado
    facturaId: integer('factura_id').references(() => factura.id),
    nota: text('nota'),
    creadoEn: text('creado_en').notNull(),
  },
  (table) => ({
    negocioFechaIdx: index('idx_pedido_negocio_fecha').on(table.negocioId, table.fechaPedido),
    personaIdx: index('idx_pedido_persona').on(table.personaId),
  })
);

export const pedidoItem = sqliteTable(
  'pedido_item',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    pedidoId: integer('pedido_id')
      .notNull()
      .references(() => pedido.id, { onDelete: 'cascade' }),
    productoBaseId: integer('producto_base_id')
      .notNull()
      .references(() => productoBase.id),
    estadoId: integer('estado_id').references(() => estadoProducto.id),
    cantidad: real('cantidad').notNull(),
    /** Cantidad realmente entregada; si es menor, el pedido queda parcial. */
    cantidadEntregada: real('cantidad_entregada'),
    precioEstimadoUsd: real('precio_estimado_usd'),
    nota: text('nota'),
  },
  (table) => ({
    pedidoIdx: index('idx_pedido_item_pedido').on(table.pedidoId),
  })
);

// ============================================
// 8. MERMAS
// ============================================
export const merma = sqliteTable(
  'merma',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    negocioId: integer('negocio_id')
      .notNull()
      .references(() => negocio.id),
    productoBaseId: integer('producto_base_id')
      .notNull()
      .references(() => productoBase.id),
    estadoId: integer('estado_id').references(() => estadoProducto.id),
    facturaItemCompraId: integer('factura_item_compra_id').references(() => facturaItem.id),
    cantidad: real('cantidad').notNull(),
    costoUsd: real('costo_usd').notNull(),
    motivo: text('motivo').notNull(),
    fecha: text('fecha').notNull(),
    anulada: integer('anulada', { mode: 'boolean' }).notNull().default(false),
    creadoEn: text('creado_en').notNull(),
  },
  (table) => ({
    negocioFechaIdx: index('idx_merma_negocio_fecha').on(table.negocioId, table.fecha),
    productoIdx: index('idx_merma_producto_anulada').on(table.productoBaseId, table.anulada),
    compraItemIdx: index('idx_merma_compra_item').on(table.facturaItemCompraId),
  })
);

// ============================================
// 9. GASTOS
// ============================================
export const gastoOperativo = sqliteTable(
  'gasto_operativo',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    negocioId: integer('negocio_id')
      .notNull()
      .references(() => negocio.id),
    fecha: text('fecha').notNull(),
    categoria: text('categoria').notNull(),
    montoUsd: real('monto_usd').notNull(),
    moneda: text('moneda').notNull(),
    ubicacionCaja: text('ubicacion_caja').notNull(),
    tasaId: integer('tasa_id').references(() => tasaCambio.id),
    montoBs: real('monto_bs'),
    nota: text('nota'),
    anulado: integer('anulado', { mode: 'boolean' }).notNull().default(false),
    creadoEn: text('creado_en').notNull(),
  },
  (table) => ({
    negocioFechaIdx: index('idx_gasto_operativo_negocio_fecha').on(
      table.negocioId,
      table.fecha,
      table.anulado
    ),
  })
);

export const gastoPersonal = sqliteTable(
  'gasto_personal',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    negocioId: integer('negocio_id')
      .notNull()
      .references(() => negocio.id),
    fecha: text('fecha').notNull(),
    montoUsd: real('monto_usd').notNull(),
    moneda: text('moneda').notNull(),
    ubicacionCaja: text('ubicacion_caja').notNull(),
    tasaId: integer('tasa_id').references(() => tasaCambio.id),
    montoBs: real('monto_bs'),
    categoria: text('categoria'),
    nota: text('nota'),
    anulado: integer('anulado', { mode: 'boolean' }).notNull().default(false),
    creadoEn: text('creado_en').notNull(),
  },
  (table) => ({
    negocioFechaIdx: index('idx_gasto_personal_negocio_fecha').on(
      table.negocioId,
      table.fecha,
      table.anulado
    ),
  })
);

// ============================================
// 10. CAJA Y CONVERSIONES
// ============================================
export const cajaMovimiento = sqliteTable(
  'caja_movimiento',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    negocioId: integer('negocio_id')
      .notNull()
      .references(() => negocio.id),
    fecha: text('fecha').notNull(),
    moneda: text('moneda').notNull(),
    ubicacion: text('ubicacion').notNull(),
    tipo: text('tipo').notNull(),
    monto: real('monto').notNull(),
    tasaId: integer('tasa_id').references(() => tasaCambio.id),
    montoUsdEquivalente: real('monto_usd_equivalente'),
    referenciaTipo: text('referencia_tipo'),
    referenciaId: integer('referencia_id'),
    nota: text('nota'),
    creadoEn: text('creado_en').notNull(),
  },
  (table) => ({
    negocioFechaIdx: index('idx_caja_negocio_fecha').on(table.negocioId, table.fecha),
    bolsilloIdx: index('idx_caja_bolsillo').on(table.negocioId, table.moneda, table.ubicacion),
  })
);

export const conversionMoneda = sqliteTable(
  'conversion_moneda',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    negocioId: integer('negocio_id')
      .notNull()
      .references(() => negocio.id),
    fecha: text('fecha').notNull(),
    monedaOrigen: text('moneda_origen').notNull(),
    ubicacionOrigen: text('ubicacion_origen').notNull(),
    monedaDestino: text('moneda_destino').notNull(),
    ubicacionDestino: text('ubicacion_destino').notNull(),
    montoEntrega: real('monto_entrega').notNull(),
    montoRecibe: real('monto_recibe').notNull(),
    tasaId: integer('tasa_id')
      .notNull()
      .references(() => tasaCambio.id),
    comisionUsd: real('comision_usd').notNull().default(0),
    nota: text('nota'),
    anulada: integer('anulada', { mode: 'boolean' }).notNull().default(false),
    creadoEn: text('creado_en').notNull(),
  },
  (table) => ({
    negocioFechaIdx: index('idx_conversion_negocio_fecha').on(table.negocioId, table.fecha),
  })
);
