import { and, desc, eq, gte, lt, sql } from 'drizzle-orm';
import { startOfMonth, subMonths } from 'date-fns';
import { db } from '../client';
import { factura, merma, negocio, tasaCambio } from '../schema';
import { redondear } from '../../lib/numeros';
import { obtenerBolsillos, listarMovimientos, type MovimientoCajaDetallado } from './cajaRepo';
import { totalesGastos } from './gastoRepo';
import { expresionSaldoFactura } from './facturaSql';
import { contarProductosStock } from './productoRepo';
import { calcularGananciaNeta } from '../../lib/rentabilidad';

export interface ResumenDashboard {
  negocio: typeof negocio.$inferSelect;
  tasa: number;
  tasaFecha: string | null;
  bolsillos: {
    divisasUsd: number;
    bancoVes: number;
    efectivoVes: number;
  };
  patrimonioUsd: number;
  porCobrarUsd: number;
  porPagarUsd: number;
  gananciaBrutaUsd: number;
  mermasUsd: number;
  gastosOperativosUsd: number;
  gastosPersonalesUsd: number;
  gananciaNetaUsd: number;
  ventasMesUsd: number;
  ticketPromedioUsd: number;
  mermasMesUsd: number;
  ventasPorMes: { mes: string; etiqueta: string; totalUsd: number }[];
  facturasVencidas: number;
  productosSinStock: number;
  totalProductos: number;
  movimientosRecientes: MovimientoCajaDetallado[];
}

function saldoFacturaSql() {
  return sql<number>`COALESCE(SUM(${expresionSaldoFactura()}), 0)`;
}

/** Calcula todos los indicadores del panel principal. */
export async function obtenerResumenDashboard(): Promise<ResumenDashboard | null> {
  const negocios = await db.select().from(negocio).limit(1);
  const negocioActual = negocios[0];
  if (!negocioActual) return null;

  const tasas = await db
    .select()
    .from(tasaCambio)
    .orderBy(desc(tasaCambio.registradaEn), desc(tasaCambio.id))
    .limit(1);
  const tasaActual = tasas[0] ?? null;
  const tasa = Number(tasaActual?.tasaBsUsd) || 0;

  const bolsillos = await obtenerBolsillos(negocioActual.id);
  const movimientosRecientes = await listarMovimientos(negocioActual.id, 6);
  const patrimonioUsd = redondear(
    bolsillos.divisasUsd + (tasa > 0 ? (bolsillos.bancoVes + bolsillos.efectivoVes) / tasa : 0),
    4
  );

  const [porCobrar] = await db
    .select({ total: saldoFacturaSql() })
    .from(factura)
    .where(
      and(
        eq(factura.negocioId, negocioActual.id),
        eq(factura.tipo, 'venta'),
        sql`factura.estado <> 'anulada'`
      )
    );

  const [porPagar] = await db
    .select({ total: saldoFacturaSql() })
    .from(factura)
    .where(
      and(
        eq(factura.negocioId, negocioActual.id),
        eq(factura.tipo, 'compra'),
        sql`factura.estado <> 'anulada'`
      )
    );

  const [ganancia] = await db
    .select({
      // Se usa el total de la factura (ya con descuentos aplicados), no la suma
      // de precios de línea, para que un ajuste reduzca la ganancia real.
      total: sql<number>`COALESCE(SUM(${factura.totalUsd}), 0) - COALESCE((
        SELECT SUM(fi.costo_unitario_usd * fi.cantidad)
        FROM factura_item fi
        INNER JOIN factura f2 ON f2.id = fi.factura_id
        WHERE f2.negocio_id = ${negocioActual.id}
          AND f2.tipo = 'venta'
          AND f2.estado <> 'anulada'
      ), 0)`,
    })
    .from(factura)
    .where(
      and(
        eq(factura.negocioId, negocioActual.id),
        eq(factura.tipo, 'venta'),
        sql`factura.estado <> 'anulada'`
      )
    );

  const desdeMes = startOfMonth(new Date()).toISOString();

  const [ventasMes] = await db
    .select({
      total: sql<number>`COALESCE(SUM(total_usd), 0)`,
      cantidad: sql<number>`COUNT(*)`,
    })
    .from(factura)
    .where(
      and(
        eq(factura.negocioId, negocioActual.id),
        eq(factura.tipo, 'venta'),
        sql`factura.estado <> 'anulada'`,
        gte(factura.fechaEmision, desdeMes)
      )
    );

  const inicioSeisMeses = startOfMonth(subMonths(new Date(), 5));
  const ventasRecientes = await db
    .select({
      mes: sql<string>`strftime('%Y-%m', ${factura.fechaEmision}, 'localtime')`,
      total: sql<number>`COALESCE(SUM(${factura.totalUsd}), 0)`,
    })
    .from(factura)
    .where(
      and(
        eq(factura.negocioId, negocioActual.id),
        eq(factura.tipo, 'venta'),
        sql`factura.estado <> 'anulada'`,
        gte(factura.fechaEmision, inicioSeisMeses.toISOString())
      )
    )
    .groupBy(sql`strftime('%Y-%m', ${factura.fechaEmision}, 'localtime')`);

  const etiquetasMeses = [
    'Ene',
    'Feb',
    'Mar',
    'Abr',
    'May',
    'Jun',
    'Jul',
    'Ago',
    'Sep',
    'Oct',
    'Nov',
    'Dic',
  ];
  const acumuladoPorMes = new Map<string, number>();
  for (let indice = 5; indice >= 0; indice -= 1) {
    const fecha = subMonths(new Date(), indice);
    const clave = `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}`;
    acumuladoPorMes.set(clave, 0);
  }
  for (const venta of ventasRecientes) {
    if (acumuladoPorMes.has(venta.mes)) {
      acumuladoPorMes.set(venta.mes, Number(venta.total) || 0);
    }
  }
  const ventasPorMes = Array.from(acumuladoPorMes, ([mes, totalUsd]) => ({
    mes,
    etiqueta: etiquetasMeses[Number(mes.slice(5, 7)) - 1] ?? mes,
    totalUsd: redondear(totalUsd, 4),
  }));

  const [mermasMes] = await db
    .select({ total: sql<number>`COALESCE(SUM(costo_usd), 0)` })
    .from(merma)
    .where(
      and(
        eq(merma.negocioId, negocioActual.id),
        eq(merma.anulada, false),
        gte(merma.fecha, desdeMes)
      )
    );

  const [mermasTotales] = await db
    .select({ total: sql<number>`COALESCE(SUM(costo_usd), 0)` })
    .from(merma)
    .where(and(eq(merma.negocioId, negocioActual.id), eq(merma.anulada, false)));

  const gastos = await totalesGastos(negocioActual.id);

  const inicioHoy = new Date();
  inicioHoy.setHours(0, 0, 0, 0);

  const [vencidas] = await db
    .select({ total: sql<number>`COUNT(*)` })
    .from(factura)
    .where(
      and(
        eq(factura.negocioId, negocioActual.id),
        sql`factura.estado NOT IN ('pagada', 'anulada')`,
        lt(factura.fechaVencimiento, inicioHoy.toISOString())
      )
    );

  const productos = await contarProductosStock();
  const productosSinStock = productos.sinStock;

  const gananciaBrutaUsd = redondear(Number(ganancia?.total) || 0, 4);
  const mermasUsd = redondear(Number(mermasTotales?.total) || 0, 4);
  const gastosOperativosUsd = redondear(gastos.operativosUsd, 4);
  const ventasMesUsd = redondear(Number(ventasMes?.total) || 0, 4);
  const cantidadVentasMes = Number(ventasMes?.cantidad) || 0;

  return {
    negocio: negocioActual,
    tasa,
    tasaFecha: tasaActual?.registradaEn ?? null,
    bolsillos,
    patrimonioUsd,
    porCobrarUsd: redondear(Number(porCobrar?.total) || 0, 4),
    porPagarUsd: redondear(Number(porPagar?.total) || 0, 4),
    gananciaBrutaUsd,
    mermasUsd,
    gastosOperativosUsd,
    gastosPersonalesUsd: redondear(gastos.personalesUsd, 4),
    gananciaNetaUsd: calcularGananciaNeta(gananciaBrutaUsd, mermasUsd, gastosOperativosUsd),
    ventasMesUsd,
    ticketPromedioUsd: cantidadVentasMes > 0 ? redondear(ventasMesUsd / cantidadVentasMes, 4) : 0,
    mermasMesUsd: redondear(Number(mermasMes?.total) || 0, 4),
    ventasPorMes,
    facturasVencidas: Number(vencidas?.total) || 0,
    productosSinStock,
    totalProductos: productos.total,
    movimientosRecientes,
  };
}
