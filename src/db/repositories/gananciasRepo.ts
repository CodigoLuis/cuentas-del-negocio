import { and, eq, sql, type SQL } from 'drizzle-orm';
import type { SQLiteColumn } from 'drizzle-orm/sqlite-core';
import { db } from '../client';
import { factura, facturaItem, gastoOperativo, gastoPersonal, merma } from '../schema';
import { redondear } from '../../lib/numeros';
import { calcularGananciaNeta } from '../../lib/rentabilidad';

export interface ReporteGanancias {
  ventasUsd: number;
  costoVendidoUsd: number;
  gananciaBrutaUsd: number;
  mermasUsd: number;
  gastosOperativosUsd: number;
  gastosPersonalesUsd: number;
  gananciaNetaUsd: number;
  comprasUsd: number;
  cantidadVentas: number;
  ticketPromedioUsd: number;
}

interface FiltroPeriodo {
  /** Fecha inicial `aaaa-mm-dd`, o `null` para sin límite. */
  desde: string | null;
  /** Fecha final `aaaa-mm-dd`, o `null` para sin límite. */
  hasta: string | null;
}

function condicionesFecha(columnaFecha: SQLiteColumn, condiciones: SQL[], periodo: FiltroPeriodo) {
  if (periodo.desde) {
    condiciones.push(sql`date(${columnaFecha}, 'localtime') >= ${periodo.desde}`);
  }
  if (periodo.hasta) {
    condiciones.push(sql`date(${columnaFecha}, 'localtime') <= ${periodo.hasta}`);
  }
}

/**
 * Calcula el resultado del negocio en un período:
 * ventas, costo de lo vendido (inversión), ganancia bruta, mermas,
 * gastos operativos y ganancia neta.
 */
export async function obtenerReporteGanancias(
  negocioId: number,
  periodo: FiltroPeriodo
): Promise<ReporteGanancias> {
  const ventasCondiciones: SQL[] = [
    eq(factura.negocioId, negocioId),
    eq(factura.tipo, 'venta'),
    sql`${factura.estado} <> 'anulada'`,
  ];
  condicionesFecha(factura.fechaEmision, ventasCondiciones, periodo);

  const comprasCondiciones: SQL[] = [
    eq(factura.negocioId, negocioId),
    eq(factura.tipo, 'compra'),
    sql`${factura.estado} <> 'anulada'`,
  ];
  condicionesFecha(factura.fechaEmision, comprasCondiciones, periodo);

  const mermasCondiciones: SQL[] = [eq(merma.negocioId, negocioId), eq(merma.anulada, false)];
  condicionesFecha(merma.fecha, mermasCondiciones, periodo);

  const gastosOperativosCondiciones: SQL[] = [
    eq(gastoOperativo.negocioId, negocioId),
    eq(gastoOperativo.anulado, false),
  ];
  condicionesFecha(gastoOperativo.fecha, gastosOperativosCondiciones, periodo);

  const gastosPersonalesCondiciones: SQL[] = [
    eq(gastoPersonal.negocioId, negocioId),
    eq(gastoPersonal.anulado, false),
  ];
  condicionesFecha(gastoPersonal.fecha, gastosPersonalesCondiciones, periodo);

  const [ventas] = await db
    .select({
      total: sql<number>`COALESCE(SUM(${factura.totalUsd}), 0)`,
      cantidad: sql<number>`COUNT(*)`,
    })
    .from(factura)
    .where(and(...ventasCondiciones));

  const [costo] = await db
    .select({
      total: sql<number>`COALESCE(SUM(${facturaItem.costoUnitarioUsd} * ${facturaItem.cantidad}), 0)`,
    })
    .from(facturaItem)
    .innerJoin(factura, eq(facturaItem.facturaId, factura.id))
    .where(and(...ventasCondiciones));

  const [compras] = await db
    .select({ total: sql<number>`COALESCE(SUM(${factura.totalUsd}), 0)` })
    .from(factura)
    .where(and(...comprasCondiciones));

  const [mermas] = await db
    .select({ total: sql<number>`COALESCE(SUM(${merma.costoUsd}), 0)` })
    .from(merma)
    .where(and(...mermasCondiciones));

  const [gastosOperativos] = await db
    .select({ total: sql<number>`COALESCE(SUM(${gastoOperativo.montoUsd}), 0)` })
    .from(gastoOperativo)
    .where(and(...gastosOperativosCondiciones));

  const [gastosPersonales] = await db
    .select({ total: sql<number>`COALESCE(SUM(${gastoPersonal.montoUsd}), 0)` })
    .from(gastoPersonal)
    .where(and(...gastosPersonalesCondiciones));

  const ventasUsd = redondear(Number(ventas?.total) || 0, 4);
  const cantidadVentas = Number(ventas?.cantidad) || 0;
  const costoVendidoUsd = redondear(Number(costo?.total) || 0, 4);
  const gananciaBrutaUsd = redondear(ventasUsd - costoVendidoUsd, 4);
  const mermasUsd = redondear(Number(mermas?.total) || 0, 4);
  const gastosOperativosUsd = redondear(Number(gastosOperativos?.total) || 0, 4);
  const gastosPersonalesUsd = redondear(Number(gastosPersonales?.total) || 0, 4);
  const gananciaNetaUsd = calcularGananciaNeta(gananciaBrutaUsd, mermasUsd, gastosOperativosUsd);

  return {
    ventasUsd,
    costoVendidoUsd,
    gananciaBrutaUsd,
    mermasUsd,
    gastosOperativosUsd,
    gastosPersonalesUsd,
    gananciaNetaUsd,
    comprasUsd: redondear(Number(compras?.total) || 0, 4),
    cantidadVentas,
    ticketPromedioUsd: cantidadVentas > 0 ? redondear(ventasUsd / cantidadVentas, 4) : 0,
  };
}
