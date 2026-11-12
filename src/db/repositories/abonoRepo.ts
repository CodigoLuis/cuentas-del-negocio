import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from '../client';
import { abono, cajaMovimiento, factura, tasaCambio } from '../schema';
import { redondear } from '../../lib/numeros';

export type MetodoPago = 'efectivo' | 'banco' | 'pago_movil' | 'divisas';

export interface RegistrarAbonoData {
  facturaId: number;
  montoUsd: number;
  metodo: MetodoPago;
  referencia?: string | null;
  nota?: string | null;
  /** Fecha del abono en ISO 8601. Por defecto, ahora. */
  fecha?: string;
  /** Tasa exacta de este pago. Si no se indica, se usa la global vigente. */
  tasaBsUsd?: number;
}

function resolverBolsillo(metodo: MetodoPago): {
  moneda: 'USD' | 'VES';
  ubicacion: 'efectivo' | 'banco' | 'divisas';
} {
  if (metodo === 'divisas') return { moneda: 'USD', ubicacion: 'divisas' };
  if (metodo === 'banco' || metodo === 'pago_movil') return { moneda: 'VES', ubicacion: 'banco' };
  return { moneda: 'VES', ubicacion: 'efectivo' };
}

/**
 * Registra un abono (cobro de venta) o un pago (deuda de compra).
 *
 * - En ventas el dinero entra a la caja (`ingreso`).
 * - En compras el dinero sale de la caja (`egreso`).
 * El abono usa la tasa indicada para ese pago o, si no se indica, la global
 * vigente; guarda esa tasa exacta en `abono.tasaBsUsd`. La factura conserva
 * la suya en `factura.tasaBsUsd`.
 */
export async function registrarAbono(data: RegistrarAbonoData) {
  if (!Number.isFinite(data.montoUsd) || data.montoUsd <= 0) {
    throw new Error('El monto debe ser mayor a 0.');
  }

  const fechaActual = new Date().toISOString();
  const fechaMovimiento = data.fecha || fechaActual;
  if (Number.isNaN(new Date(fechaMovimiento).getTime())) {
    throw new Error('La fecha del abono no es válida.');
  }

  return db.transaction(async (tx) => {
    const facturas = await tx.select().from(factura).where(eq(factura.id, data.facturaId)).limit(1);

    const facturaActual = facturas[0];
    if (!facturaActual) throw new Error('La factura no existe.');
    if (facturaActual.estado === 'anulada') throw new Error('La factura está anulada.');

    const tasas = await tx
      .select()
      .from(tasaCambio)
      .orderBy(desc(tasaCambio.registradaEn), desc(tasaCambio.id))
      .limit(1);
    const tasaActual = tasas[0];
    if (!tasaActual) throw new Error('No hay una tasa de cambio registrada.');

    const tasaAbono = redondear(
      Number(data.tasaBsUsd) > 0 ? Number(data.tasaBsUsd) : Number(tasaActual.tasaBsUsd) || 0,
      4
    );
    if (tasaAbono <= 0) throw new Error('La tasa del pago no es válida.');

    const abonado = await tx
      .select({ total: sql<number>`COALESCE(SUM(monto_usd), 0)` })
      .from(abono)
      .where(and(eq(abono.facturaId, data.facturaId), eq(abono.anulado, false)));

    const totalAbonado = Number(abonado[0]?.total) || 0;
    const saldo =
      facturaActual.estado === 'pagada'
        ? 0
        : redondear((Number(facturaActual.totalUsd) || 0) - totalAbonado, 4);

    if (saldo <= 0.0001) {
      throw new Error('La factura ya está pagada.');
    }
    if (data.montoUsd > saldo + 0.0001) {
      throw new Error(`El monto supera el saldo pendiente ($${saldo.toFixed(2)}).`);
    }

    const { moneda, ubicacion } = resolverBolsillo(data.metodo);
    const montoBs = redondear(data.montoUsd * tasaAbono, 4);
    const esCompra = facturaActual.tipo === 'compra';

    if (esCompra) {
      const montoEnBolsillo = moneda === 'USD' ? data.montoUsd : montoBs;
      const saldosCaja = await tx
        .select({
          total: sql<number>`COALESCE(SUM(CASE WHEN tipo IN ('ingreso', 'conversion_entrada') THEN monto ELSE -monto END), 0)`,
        })
        .from(cajaMovimiento)
        .where(
          and(
            eq(cajaMovimiento.negocioId, facturaActual.negocioId),
            eq(cajaMovimiento.moneda, moneda),
            eq(cajaMovimiento.ubicacion, ubicacion)
          )
        );

      const saldoCaja = Number(saldosCaja[0]?.total) || 0;
      if (saldoCaja + 0.01 < montoEnBolsillo) {
        throw new Error(
          `Saldo insuficiente en ${ubicacion}. Disponible: ${saldoCaja.toFixed(2)} ${moneda}.`
        );
      }
    }

    const [nuevoAbono] = await tx
      .insert(abono)
      .values({
        facturaId: data.facturaId,
        fecha: fechaMovimiento,
        metodo: data.metodo,
        moneda,
        ubicacionCaja: ubicacion,
        montoBs,
        montoUsd: redondear(data.montoUsd, 4),
        tasaId: tasaActual.id,
        tasaBsUsd: tasaAbono,
        referencia: data.referencia?.trim() || null,
        nota: data.nota?.trim() || null,
        anulado: false,
        creadoEn: fechaActual,
      })
      .returning();

    await tx.insert(cajaMovimiento).values({
      negocioId: facturaActual.negocioId,
      fecha: fechaMovimiento,
      moneda,
      ubicacion,
      tipo: esCompra ? 'egreso' : 'ingreso',
      monto: moneda === 'USD' ? redondear(data.montoUsd, 4) : montoBs,
      montoUsdEquivalente: redondear(data.montoUsd, 4),
      tasaId: tasaActual.id,
      referenciaTipo: 'abono',
      referenciaId: nuevoAbono.id,
      nota: esCompra ? 'Pago a factura de compra' : 'Abono a factura de venta',
      creadoEn: fechaActual,
    });

    const totalPagado = totalAbonado + data.montoUsd;
    if (totalPagado >= (Number(facturaActual.totalUsd) || 0) - 0.0001) {
      await tx.update(factura).set({ estado: 'pagada' }).where(eq(factura.id, data.facturaId));
    }

    return nuevoAbono;
  });
}

/** Abonos activos de una factura, del más reciente al más antiguo. */
export async function obtenerAbonosFactura(facturaId: number) {
  return db
    .select()
    .from(abono)
    .where(and(eq(abono.facturaId, facturaId), eq(abono.anulado, false)))
    .orderBy(desc(abono.fecha), desc(abono.id));
}
