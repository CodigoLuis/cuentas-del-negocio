import { and, asc, desc, eq, isNull, ne, sql } from 'drizzle-orm';
import { db } from '../client';
import { estadoProducto, factura, facturaItem, loteConsumo, merma, productoBase } from '../schema';
import { calcularAsignacionFifo } from '../../lib/inventario';

export interface RegistrarMermaData {
  negocioId: number;
  productoBaseId: number;
  estadoId: number | null;
  cantidad: number;
  motivo: string;
  /** Fecha del movimiento en ISO 8601. Por defecto, ahora. */
  fecha?: string;
}

export interface MermaListado {
  /** Marca de creación compartida por las filas de una misma operación. */
  grupo: string;
  productoBaseId: number;
  estadoId: number | null;
  producto: string;
  unidad: string;
  estado: string | null;
  cantidad: number;
  costoTotalUsd: number;
  motivo: string;
  fecha: string;
}

export interface AnularMermaData {
  negocioId: number;
  grupo: string;
  productoBaseId: number;
  estadoId: number | null;
  motivo: string;
  fecha: string;
}

/**
 * Registra una merma consumiendo los lotes de compra más antiguos.
 *
 * Se guarda una fila por lote afectado para que el cálculo FIFO de las ventas
 * sepa qué existencia ya no está disponible. El costo se toma del lote y se
 * guarda como costo total de la fila; la lista agrupa las filas de una misma
 * operación por su marca `creadoEn`.
 */
export async function registrarMerma(data: RegistrarMermaData) {
  const cantidad = Number(data.cantidad);
  const motivo = data.motivo.trim();
  if (!Number.isFinite(cantidad) || cantidad <= 0) {
    throw new Error('La cantidad de la merma debe ser mayor a 0.');
  }
  if (!motivo) throw new Error('Escribe el motivo de la merma.');

  const fecha = data.fecha ?? new Date().toISOString();
  if (Number.isNaN(new Date(fecha).getTime())) {
    throw new Error('La fecha de la merma no es válida.');
  }

  return db.transaction(async (tx) => {
    const producto = await tx
      .select({ id: productoBase.id, nombre: productoBase.nombre })
      .from(productoBase)
      .where(eq(productoBase.id, data.productoBaseId))
      .limit(1);
    if (producto.length === 0) throw new Error('El producto seleccionado no existe.');

    const lotes = await tx
      .select({
        id: facturaItem.id,
        cantidad: facturaItem.cantidad,
        costoUnitarioUsd: facturaItem.costoUnitarioUsd,
        fecha: factura.fechaEmision,
      })
      .from(facturaItem)
      .innerJoin(factura, eq(facturaItem.facturaId, factura.id))
      .where(
        and(
          eq(factura.tipo, 'compra'),
          ne(factura.estado, 'anulada'),
          eq(facturaItem.productoBaseId, data.productoBaseId)
        )
      )
      .orderBy(asc(factura.fechaEmision), asc(facturaItem.id));

    const consumos = await tx
      .select({
        itemId: loteConsumo.facturaItemCompraId,
        total: sql<number>`SUM(cantidad)`,
      })
      .from(loteConsumo)
      .groupBy(loteConsumo.facturaItemCompraId);

    const mapaConsumos = new Map<number, number>(
      consumos.map((fila) => [fila.itemId, Number(fila.total) || 0])
    );

    const mermas = await tx
      .select({
        itemId: merma.facturaItemCompraId,
        total: sql<number>`SUM(cantidad)`,
      })
      .from(merma)
      .where(eq(merma.anulada, false))
      .groupBy(merma.facturaItemCompraId);

    const mapaMermas = new Map<number, number>(
      mermas
        .filter((fila) => fila.itemId !== null)
        .map((fila) => [fila.itemId as number, Number(fila.total) || 0])
    );

    const { asignaciones, totalDisponible, faltante, costoTotalUsd } = calcularAsignacionFifo(
      cantidad,
      lotes.map((lote) => ({
        id: lote.id,
        disponible:
          (Number(lote.cantidad) || 0) -
          (mapaConsumos.get(lote.id) ?? 0) -
          (mapaMermas.get(lote.id) ?? 0),
        costoUnitarioUsd: Number(lote.costoUnitarioUsd) || 0,
      }))
    );

    if (faltante > 0.0001) {
      throw new Error(
        `No hay stock suficiente para registrar la merma. Disponible: ${totalDisponible}.`
      );
    }

    const creadoEn = new Date().toISOString();

    for (const asignacion of asignaciones) {
      await tx.insert(merma).values({
        negocioId: data.negocioId,
        productoBaseId: data.productoBaseId,
        estadoId: data.estadoId,
        facturaItemCompraId: asignacion.loteId,
        cantidad: asignacion.cantidad,
        costoUsd: asignacion.costoTotalUsd,
        motivo,
        fecha,
        anulada: false,
        creadoEn,
      });
    }

    return { cantidad, costoTotalUsd, creadoEn };
  });
}

/** Historial de mermas agrupado por operación. */
export async function listarMermas(negocioId: number): Promise<MermaListado[]> {
  const filas = await db
    .select({
      grupo: merma.creadoEn,
      productoBaseId: merma.productoBaseId,
      estadoId: merma.estadoId,
      producto: productoBase.nombre,
      unidad: productoBase.unidadDefault,
      estado: estadoProducto.nombre,
      cantidad: sql<number>`SUM(${merma.cantidad})`,
      costoTotalUsd: sql<number>`SUM(${merma.costoUsd})`,
      motivo: merma.motivo,
      fecha: merma.fecha,
    })
    .from(merma)
    .innerJoin(productoBase, eq(merma.productoBaseId, productoBase.id))
    .leftJoin(estadoProducto, eq(merma.estadoId, estadoProducto.id))
    .where(and(eq(merma.negocioId, negocioId), eq(merma.anulada, false)))
    .groupBy(
      merma.creadoEn,
      merma.productoBaseId,
      merma.estadoId,
      merma.motivo,
      merma.fecha,
      productoBase.nombre,
      productoBase.unidadDefault,
      estadoProducto.nombre
    )
    .orderBy(desc(merma.fecha), desc(merma.creadoEn));

  return filas.map((fila) => ({
    ...fila,
    unidad: fila.unidad ?? 'kg',
    cantidad: Number(fila.cantidad) || 0,
    costoTotalUsd: Number(fila.costoTotalUsd) || 0,
  }));
}

/**
 * Anula una operación de merma completa.
 *
 * Las filas anuladas dejan de restar stock y de consumir lotes FIFO, pero se
 * conservan en la base de datos como historial. No se recalculan los costos de
 * ventas que se hayan registrado después de la merma.
 */
export async function anularMerma(data: AnularMermaData): Promise<number> {
  const condiciones = [
    eq(merma.negocioId, data.negocioId),
    eq(merma.creadoEn, data.grupo),
    eq(merma.productoBaseId, data.productoBaseId),
    eq(merma.motivo, data.motivo),
    eq(merma.fecha, data.fecha),
    eq(merma.anulada, false),
  ];

  if (data.estadoId === null) {
    condiciones.push(isNull(merma.estadoId));
  } else {
    condiciones.push(eq(merma.estadoId, data.estadoId));
  }

  const filas = await db
    .update(merma)
    .set({ anulada: true })
    .where(and(...condiciones))
    .returning({ id: merma.id });

  if (filas.length === 0) {
    throw new Error('La merma ya no existe o ya fue anulada.');
  }
  return filas.length;
}
