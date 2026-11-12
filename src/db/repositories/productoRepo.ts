import { and, eq, sql } from 'drizzle-orm';
import { db } from '../client';
import { categoriaProducto, estadoProducto, productoBase } from '../schema';

export type ProductoBase = typeof productoBase.$inferSelect;
export type EstadoProducto = typeof estadoProducto.$inferSelect;
export type CategoriaProducto = typeof categoriaProducto.$inferSelect;

export interface ProductoConStock extends ProductoBase {
  stock: number;
}

/**
 * Expresión SQL de stock: compras - ventas - mermas no anuladas.
 * Se reutiliza para la lista del catálogo y para la ficha de un producto.
 */
function expresionStock() {
  return sql<number>`(
    COALESCE((
      SELECT SUM(fi.cantidad)
      FROM factura_item fi
      INNER JOIN factura f ON f.id = fi.factura_id
      WHERE f.tipo = 'compra' AND f.estado <> 'anulada'
        AND fi.producto_base_id = producto_base.id
    ), 0)
    - COALESCE((
      SELECT SUM(fi.cantidad)
      FROM factura_item fi
      INNER JOIN factura f ON f.id = fi.factura_id
      WHERE f.tipo = 'venta' AND f.estado <> 'anulada'
        AND fi.producto_base_id = producto_base.id
    ), 0)
    - COALESCE((
      SELECT SUM(m.cantidad)
      FROM merma m
      WHERE m.anulada = 0 AND m.producto_base_id = producto_base.id
    ), 0)
  )`;
}

/** Productos activos con su stock actual. */
export async function obtenerProductosConStock(): Promise<ProductoConStock[]> {
  const filas = await db
    .select({
      id: productoBase.id,
      nombre: productoBase.nombre,
      categoria: productoBase.categoria,
      unidadDefault: productoBase.unidadDefault,
      activo: productoBase.activo,
      creadoEn: productoBase.creadoEn,
      stock: expresionStock(),
    })
    .from(productoBase)
    .where(eq(productoBase.activo, true))
    .orderBy(productoBase.nombre);

  return filas.map((fila) => ({ ...fila, stock: Number(fila.stock) || 0 }));
}

/**
 * Cuenta productos activos y cuántos no tienen stock.
 * Evita cargar todo el catálogo solo para mostrar los indicadores del panel.
 */
export async function contarProductosStock(): Promise<{ total: number; sinStock: number }> {
  const [fila] = await db
    .select({
      total: sql<number>`COUNT(*)`,
      sinStock: sql<number>`COALESCE(SUM(CASE WHEN ${expresionStock()} <= 0 THEN 1 ELSE 0 END), 0)`,
    })
    .from(productoBase)
    .where(eq(productoBase.activo, true));

  return {
    total: Number(fila?.total) || 0,
    sinStock: Number(fila?.sinStock) || 0,
  };
}

/** Productos activos sin calcular stock (para selects simples). */
export async function obtenerProductosBase(): Promise<ProductoBase[]> {
  return db
    .select()
    .from(productoBase)
    .where(eq(productoBase.activo, true))
    .orderBy(productoBase.nombre);
}

/** Estados de producto activos (Limpia, Sucia, Seleccionada...). */
export async function obtenerEstadosProducto(): Promise<EstadoProducto[]> {
  return db
    .select()
    .from(estadoProducto)
    .where(eq(estadoProducto.activo, true))
    .orderBy(estadoProducto.nombre);
}

/**
 * Categorías disponibles: las registradas en la tabla más las que ya usan
 * productos existentes. Devuelve solo los nombres para usarlos en selects.
 */
export async function obtenerCategoriasProducto(): Promise<string[]> {
  const [registradas, usadas] = await Promise.all([
    db
      .select({ nombre: categoriaProducto.nombre })
      .from(categoriaProducto)
      .where(eq(categoriaProducto.activo, true)),
    db
      .selectDistinct({ nombre: productoBase.categoria })
      .from(productoBase)
      .where(sql`${productoBase.categoria} IS NOT NULL`),
  ]);

  const nombres = new Set<string>();
  for (const fila of registradas) nombres.add(fila.nombre);
  for (const fila of usadas) {
    const nombre = fila.nombre?.trim();
    if (nombre) nombres.add(nombre);
  }

  return Array.from(nombres).sort((a, b) => a.localeCompare(b, 'es'));
}

/** Crea una categoría de producto. Devuelve el nombre guardado. */
export async function crearCategoriaProducto(nombre: string): Promise<string> {
  const limpio = nombre.trim();
  if (!limpio) throw new Error('El nombre de la categoría es obligatorio.');

  const existentes = await db
    .select({ nombre: categoriaProducto.nombre })
    .from(categoriaProducto)
    .where(sql`lower(${categoriaProducto.nombre}) = lower(${limpio})`)
    .limit(1);

  if (existentes.length > 0) return existentes[0].nombre;

  const [creada] = await db
    .insert(categoriaProducto)
    .values({
      nombre: limpio,
      activo: true,
      creadoEn: new Date().toISOString(),
    })
    .returning();

  return creada.nombre;
}

/** Stock actual de un producto concreto. */
export async function obtenerStockProducto(productoId: number): Promise<number> {
  const filas = await db
    .select({ stock: expresionStock() })
    .from(productoBase)
    .where(eq(productoBase.id, productoId))
    .limit(1);

  return Number(filas[0]?.stock) || 0;
}

/** Crea un producto base. Valida que el nombre no esté repetido. */
export async function crearProducto(datos: {
  nombre: string;
  categoria?: string | null;
  unidadDefault?: string;
}): Promise<ProductoBase> {
  const nombre = datos.nombre.trim();
  if (!nombre) throw new Error('El nombre del producto es obligatorio.');

  const existentes = await db
    .select({ id: productoBase.id })
    .from(productoBase)
    .where(sql`lower(${productoBase.nombre}) = lower(${nombre})`)
    .limit(1);

  if (existentes.length > 0) {
    throw new Error('Ya existe un producto con ese nombre.');
  }

  const [creado] = await db
    .insert(productoBase)
    .values({
      nombre,
      categoria: datos.categoria?.trim() || null,
      unidadDefault: datos.unidadDefault?.trim() || 'kg',
      activo: true,
      creadoEn: new Date().toISOString(),
    })
    .returning();

  return creado;
}

/** Crea un estado de producto. Valida que el nombre no esté repetido. */
export async function crearEstado(nombre: string): Promise<EstadoProducto> {
  const limpio = nombre.trim();
  if (!limpio) throw new Error('El nombre del estado es obligatorio.');

  const existentes = await db
    .select({ id: estadoProducto.id })
    .from(estadoProducto)
    .where(sql`lower(${estadoProducto.nombre}) = lower(${limpio})`)
    .limit(1);

  if (existentes.length > 0) {
    throw new Error('Ya existe un estado con ese nombre.');
  }

  const [creado] = await db
    .insert(estadoProducto)
    .values({
      nombre: limpio,
      activo: true,
      creadoEn: new Date().toISOString(),
    })
    .returning();

  return creado;
}

/** Busca un producto por id (incluye inactivos). */
export async function obtenerProductoPorId(productoId: number): Promise<ProductoBase | null> {
  const filas = await db
    .select()
    .from(productoBase)
    .where(and(eq(productoBase.id, productoId)))
    .limit(1);
  return filas[0] ?? null;
}
