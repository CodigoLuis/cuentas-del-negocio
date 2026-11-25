import { and, eq, sql } from 'drizzle-orm';
import { db } from '../client';
import { factura } from '../schema';

export interface DiaMovimiento {
  dia: string;
  compras: number;
  ventas: number;
  totalComprasUsd: number;
  totalVentasUsd: number;
}

/**
 * Días con compras o ventas registradas, del más reciente al más antiguo.
 * Se usa para elegir rangos sin recorrer todo el historial en el teléfono.
 */
export async function obtenerDiasConMovimiento(negocioId: number): Promise<DiaMovimiento[]> {
  const filas = await db
    .select({
      dia: sql<string>`date(${factura.fechaEmision}, 'localtime')`,
      tipo: factura.tipo,
      cantidad: sql<number>`COUNT(*)`,
      total: sql<number>`COALESCE(SUM(${factura.totalUsd}), 0)`,
    })
    .from(factura)
    .where(
      and(
        eq(factura.negocioId, negocioId),
        sql`${factura.estado} <> 'anulada'`,
        sql`${factura.tipo} IN ('compra', 'venta')`
      )
    )
    .groupBy(sql`date(${factura.fechaEmision}, 'localtime')`, factura.tipo)
    .orderBy(sql`date(${factura.fechaEmision}, 'localtime') DESC`);

  const mapa = new Map<string, DiaMovimiento>();
  for (const fila of filas) {
    const dia = fila.dia;
    if (!dia) continue;
    const actual = mapa.get(dia) ?? {
      dia,
      compras: 0,
      ventas: 0,
      totalComprasUsd: 0,
      totalVentasUsd: 0,
    };
    const cantidad = Number(fila.cantidad) || 0;
    const total = Number(fila.total) || 0;
    if (fila.tipo === 'compra') {
      actual.compras += cantidad;
      actual.totalComprasUsd += total;
    } else {
      actual.ventas += cantidad;
      actual.totalVentasUsd += total;
    }
    mapa.set(dia, actual);
  }

  return Array.from(mapa.values()).sort((a, b) => b.dia.localeCompare(a.dia));
}
