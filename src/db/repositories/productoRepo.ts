import { and, desc, eq, inArray, ne, sql } from 'drizzle-orm';
import { db } from '../client';
import { categoriaProducto, estadoProducto, factura, facturaItem, productoBase } from '../schema';
import { ultimosPreciosDeLotes } from '../../lib/inventario';

export type ProductoBase = typeof productoBase.$inferSelect;
export type EstadoProducto = typeof estadoProducto.$inferSelect;
export type CategoriaProducto = typeof categoriaProducto.$inferSelect;

export interface ProductoConStock extends ProductoBase {
  stock: number;
  /**
   * Precios unitarios de compra de los lotes que todavía tienen existencia,
   * del más nuevo al más antiguo. Máximo 3 precios distintos.
   */
  preciosCompraUsd: number[];
  /** Estado con el que se registró la última compra del producto, si existe. */
  ultimoEstadoId?: number | null;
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

interface LoteCompraDisponible {
  itemId: number;
  fecha: string;
  costoUnitarioUsd: number;
  disponible: number;
}

/**
 * Lotes de compra que todavía tienen existencia, agrupados por producto.
 * Se descuentan las ventas (lote_consumo) y las mermas, igual que el FIFO de
 * las ventas, para no mezclar precios de mercancía ya vendida.
 */
async function obtenerLotesDisponiblesPorProducto(
  productoIds?: number[],
  incluirInactivos = false
): Promise<Map<number, LoteCompraDisponible[]>> {
  const filas = await db
    .select({
      productoBaseId: facturaItem.productoBaseId,
      itemId: facturaItem.id,
      fecha: factura.fechaEmision,
      costoUnitarioUsd: facturaItem.costoUnitarioUsd,
      disponible: sql<number>`(
        ${facturaItem.cantidad}
        - COALESCE((
          SELECT SUM(lc.cantidad)
          FROM lote_consumo lc
          WHERE lc.factura_item_compra_id = ${facturaItem.id}
        ), 0)
        - COALESCE((
          SELECT SUM(m.cantidad)
          FROM merma m
          WHERE m.anulada = 0 AND m.factura_item_compra_id = ${facturaItem.id}
        ), 0)
      )`,
    })
    .from(facturaItem)
    .innerJoin(factura, eq(facturaItem.facturaId, factura.id))
    .innerJoin(productoBase, eq(facturaItem.productoBaseId, productoBase.id))
    .where(
      and(
        eq(factura.tipo, 'compra'),
        ne(factura.estado, 'anulada'),
        eq(productoBase.eliminado, false),
        incluirInactivos ? sql`1 = 1` : eq(productoBase.activo, true),
        productoIds && productoIds.length > 0
          ? inArray(facturaItem.productoBaseId, productoIds)
          : undefined
      )
    )
    .orderBy(desc(factura.fechaEmision), desc(facturaItem.id));

  const mapa = new Map<number, LoteCompraDisponible[]>();
  for (const fila of filas) {
    const disponible = Number(fila.disponible) || 0;
    if (disponible <= 0.0001) continue;

    const lista = mapa.get(fila.productoBaseId) ?? [];
    lista.push({
      itemId: fila.itemId,
      fecha: fila.fecha,
      costoUnitarioUsd: Number(fila.costoUnitarioUsd) || 0,
      disponible,
    });
    mapa.set(fila.productoBaseId, lista);
  }
  return mapa;
}

/** Productos activos con su stock actual y los precios de compra en existencia. */
export async function obtenerProductosConStock(
  incluirInactivos = false
): Promise<ProductoConStock[]> {
  const [filas, lotesPorProducto] = await Promise.all([
    db
      .select({
        id: productoBase.id,
        nombre: productoBase.nombre,
        categoria: productoBase.categoria,
        unidadDefault: productoBase.unidadDefault,
        activo: productoBase.activo,
        eliminado: productoBase.eliminado,
        creadoEn: productoBase.creadoEn,
        stock: expresionStock(),
        ultimoEstadoId: sql<number | null>`(
          SELECT fi.estado_id
          FROM factura_item fi
          INNER JOIN factura f ON f.id = fi.factura_id
          WHERE f.tipo = 'compra' AND f.estado <> 'anulada'
            AND fi.producto_base_id = producto_base.id
          ORDER BY f.fecha_emision DESC, fi.id DESC
          LIMIT 1
        )`,
      })
      .from(productoBase)
      .where(
        and(
          eq(productoBase.eliminado, false),
          incluirInactivos ? sql`1 = 1` : eq(productoBase.activo, true)
        )
      )
      .orderBy(productoBase.nombre),
    obtenerLotesDisponiblesPorProducto(undefined, incluirInactivos),
  ]);

  return filas.map((fila) => ({
    ...fila,
    stock: Number(fila.stock) || 0,
    ultimoEstadoId: fila.ultimoEstadoId ? Number(fila.ultimoEstadoId) : null,
    preciosCompraUsd: ultimosPreciosDeLotes(lotesPorProducto.get(fila.id) ?? []),
  }));
}

/**
 * Precios de compra con existencia, indexados por producto.
 * Se usa para mostrar referencias de costo en pedidos y otras pantallas internas.
 */
export async function obtenerPreciosCompraPorProducto(
  maximo = 3,
  productoIds?: number[]
): Promise<Map<number, number[]>> {
  const lotes = await obtenerLotesDisponiblesPorProducto(productoIds);
  const mapa = new Map<number, number[]>();
  for (const [productoId, lista] of lotes) {
    mapa.set(productoId, ultimosPreciosDeLotes(lista, maximo));
  }
  return mapa;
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
    .where(and(eq(productoBase.activo, true), eq(productoBase.eliminado, false)));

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
    .where(and(eq(productoBase.activo, true), eq(productoBase.eliminado, false)))
    .orderBy(productoBase.nombre);
}

/** Estados de producto (activos o todos, para el catálogo). */
export async function obtenerEstadosProducto(incluirInactivos = false): Promise<EstadoProducto[]> {
  return db
    .select()
    .from(estadoProducto)
    .where(
      and(
        eq(estadoProducto.eliminado, false),
        incluirInactivos ? sql`1 = 1` : eq(estadoProducto.activo, true)
      )
    )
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
      .where(and(eq(categoriaProducto.activo, true), eq(categoriaProducto.eliminado, false))),
    db
      .selectDistinct({ nombre: productoBase.categoria })
      .from(productoBase)
      .where(and(sql`${productoBase.categoria} IS NOT NULL`, eq(productoBase.eliminado, false))),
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
    .select({
      id: categoriaProducto.id,
      nombre: categoriaProducto.nombre,
      eliminado: categoriaProducto.eliminado,
    })
    .from(categoriaProducto)
    .where(sql`lower(${categoriaProducto.nombre}) = lower(${limpio})`)
    .limit(1);

  if (existentes.length > 0) {
    if (existentes[0].eliminado) {
      await db
        .update(categoriaProducto)
        .set({ activo: true, eliminado: false })
        .where(eq(categoriaProducto.id, existentes[0].id));
    }
    return existentes[0].eliminado ? limpio : existentes[0].nombre;
  }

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

/** Categorías registradas en la tabla, con su id para editar o desactivar. */
export async function obtenerCategoriasRegistradas(
  incluirInactivas = false
): Promise<CategoriaProducto[]> {
  return db
    .select()
    .from(categoriaProducto)
    .where(
      and(
        eq(categoriaProducto.eliminado, false),
        incluirInactivas ? sql`1 = 1` : eq(categoriaProducto.activo, true)
      )
    )
    .orderBy(categoriaProducto.nombre);
}

/** Actualiza un producto existente. */
export async function actualizarProducto(
  productoId: number,
  datos: { nombre: string; categoria?: string | null; unidadDefault?: string }
): Promise<ProductoBase> {
  const nombre = datos.nombre.trim();
  if (!nombre) throw new Error('El nombre del producto es obligatorio.');

  const existentes = await db
    .select({ id: productoBase.id })
    .from(productoBase)
    .where(
      sql`lower(${productoBase.nombre}) = lower(${nombre}) AND ${productoBase.id} <> ${productoId}`
    )
    .limit(1);
  if (existentes.length > 0) throw new Error('Ya existe un producto con ese nombre.');

  const [actualizado] = await db
    .update(productoBase)
    .set({
      nombre,
      categoria: datos.categoria?.trim() || null,
      unidadDefault: datos.unidadDefault?.trim() || 'kg',
    })
    .where(eq(productoBase.id, productoId))
    .returning();
  if (!actualizado) throw new Error('El producto no existe.');
  return actualizado;
}

/** Desactiva un producto sin borrar su historial. */
export async function desactivarProducto(productoId: number): Promise<void> {
  await db.update(productoBase).set({ activo: false }).where(eq(productoBase.id, productoId));
}

/** Reactiva un producto desactivado por error. */
export async function activarProducto(productoId: number): Promise<void> {
  await db.update(productoBase).set({ activo: true }).where(eq(productoBase.id, productoId));
}

/** Oculta un producto del catálogo sin borrar su historial. */
export async function eliminarProducto(productoId: number): Promise<void> {
  const [producto] = await db
    .select({ activo: productoBase.activo, eliminado: productoBase.eliminado })
    .from(productoBase)
    .where(eq(productoBase.id, productoId))
    .limit(1);
  if (!producto) throw new Error('El producto no existe.');
  if (producto.eliminado) throw new Error('El producto ya está eliminado.');
  if (producto.activo) throw new Error('Primero desactiva el producto para poder eliminarlo.');
  await db.update(productoBase).set({ eliminado: true }).where(eq(productoBase.id, productoId));
}

/** Actualiza el nombre de un estado. */
export async function actualizarEstado(estadoId: number, nombre: string): Promise<EstadoProducto> {
  const limpio = nombre.trim();
  if (!limpio) throw new Error('El nombre del estado es obligatorio.');

  const existentes = await db
    .select({ id: estadoProducto.id })
    .from(estadoProducto)
    .where(
      sql`lower(${estadoProducto.nombre}) = lower(${limpio}) AND ${estadoProducto.id} <> ${estadoId}`
    )
    .limit(1);
  if (existentes.length > 0) throw new Error('Ya existe un estado con ese nombre.');

  const [actualizado] = await db
    .update(estadoProducto)
    .set({ nombre: limpio })
    .where(eq(estadoProducto.id, estadoId))
    .returning();
  if (!actualizado) throw new Error('El estado no existe.');
  return actualizado;
}

/** Desactiva un estado sin borrar su historial. */
export async function desactivarEstado(estadoId: number): Promise<void> {
  await db.update(estadoProducto).set({ activo: false }).where(eq(estadoProducto.id, estadoId));
}

/** Reactiva un estado desactivado por error. */
export async function activarEstado(estadoId: number): Promise<void> {
  await db.update(estadoProducto).set({ activo: true }).where(eq(estadoProducto.id, estadoId));
}

/** Oculta un estado del catálogo sin borrar su historial. */
export async function eliminarEstado(estadoId: number): Promise<void> {
  const [estado] = await db
    .select({ activo: estadoProducto.activo, eliminado: estadoProducto.eliminado })
    .from(estadoProducto)
    .where(eq(estadoProducto.id, estadoId))
    .limit(1);
  if (!estado) throw new Error('El estado no existe.');
  if (estado.eliminado) throw new Error('El estado ya está eliminado.');
  if (estado.activo) throw new Error('Primero desactiva el estado para poder eliminarlo.');
  await db.update(estadoProducto).set({ eliminado: true }).where(eq(estadoProducto.id, estadoId));
}

/** Actualiza el nombre de una categoría. */
export async function actualizarCategoria(
  categoriaId: number,
  nombre: string
): Promise<CategoriaProducto> {
  const limpio = nombre.trim();
  if (!limpio) throw new Error('El nombre de la categoría es obligatorio.');

  const existentes = await db
    .select({ id: categoriaProducto.id })
    .from(categoriaProducto)
    .where(
      sql`lower(${categoriaProducto.nombre}) = lower(${limpio}) AND ${categoriaProducto.id} <> ${categoriaId}`
    )
    .limit(1);
  if (existentes.length > 0) throw new Error('Ya existe una categoría con ese nombre.');

  const [actualizada] = await db
    .update(categoriaProducto)
    .set({ nombre: limpio })
    .where(eq(categoriaProducto.id, categoriaId))
    .returning();
  if (!actualizada) throw new Error('La categoría no existe.');
  return actualizada;
}

/** Desactiva una categoría sin borrar su historial. */
export async function desactivarCategoria(categoriaId: number): Promise<void> {
  await db
    .update(categoriaProducto)
    .set({ activo: false })
    .where(eq(categoriaProducto.id, categoriaId));
}

/** Reactiva una categoría desactivada por error. */
export async function activarCategoria(categoriaId: number): Promise<void> {
  await db
    .update(categoriaProducto)
    .set({ activo: true })
    .where(eq(categoriaProducto.id, categoriaId));
}

/** Oculta una categoría del catálogo sin borrar su historial. */
export async function eliminarCategoria(categoriaId: number): Promise<void> {
  const [categoria] = await db
    .select({
      nombre: categoriaProducto.nombre,
      activo: categoriaProducto.activo,
      eliminado: categoriaProducto.eliminado,
    })
    .from(categoriaProducto)
    .where(eq(categoriaProducto.id, categoriaId))
    .limit(1);
  if (!categoria) throw new Error('La categoría no existe.');
  if (categoria.eliminado) throw new Error('La categoría ya está eliminada.');
  if (categoria.activo) throw new Error('Primero desactiva la categoría para poder eliminarla.');

  const [usos] = await db
    .select({ total: sql<number>`COUNT(*)` })
    .from(productoBase)
    .where(and(eq(productoBase.categoria, categoria.nombre), eq(productoBase.eliminado, false)));
  if ((Number(usos?.total) || 0) > 0) {
    throw new Error(
      'No se puede eliminar: hay productos que usan esta categoría. Cámbialos primero.'
    );
  }

  await db
    .update(categoriaProducto)
    .set({ eliminado: true })
    .where(eq(categoriaProducto.id, categoriaId));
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
    .select({ id: productoBase.id, eliminado: productoBase.eliminado })
    .from(productoBase)
    .where(sql`lower(${productoBase.nombre}) = lower(${nombre})`)
    .limit(1);

  if (existentes.length > 0) {
    if (existentes[0].eliminado) {
      const [reactivado] = await db
        .update(productoBase)
        .set({
          categoria: datos.categoria?.trim() || null,
          unidadDefault: datos.unidadDefault?.trim() || 'kg',
          activo: true,
          eliminado: false,
        })
        .where(eq(productoBase.id, existentes[0].id))
        .returning();
      return reactivado;
    }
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
    .select({ id: estadoProducto.id, eliminado: estadoProducto.eliminado })
    .from(estadoProducto)
    .where(sql`lower(${estadoProducto.nombre}) = lower(${limpio})`)
    .limit(1);

  if (existentes.length > 0) {
    if (existentes[0].eliminado) {
      const [reactivado] = await db
        .update(estadoProducto)
        .set({ activo: true, eliminado: false })
        .where(eq(estadoProducto.id, existentes[0].id))
        .returning();
      return reactivado;
    }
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
