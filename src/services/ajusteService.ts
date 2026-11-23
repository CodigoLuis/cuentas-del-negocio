import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from '../db/client';
import { abono, ajusteFactura, cajaMovimiento, factura, tasaCambio } from '../db/schema';
import { redondear } from '../lib/numeros';

export type DestinoDevolucion = 'ninguna' | 'efectivo_usd' | 'efectivo_bs' | 'banco_bs';

export interface AplicarDescuentoData {
  facturaId: number;
  montoUsd: number;
  motivo: string;
  fecha?: string;
  devolucion?: DestinoDevolucion;
}

function bolsilloDevolucion(destino: DestinoDevolucion): {
  moneda: 'USD' | 'VES';
  ubicacion: 'efectivo' | 'banco' | 'divisas';
} {
  if (destino === 'efectivo_usd') return { moneda: 'USD', ubicacion: 'divisas' };
  if (destino === 'banco_bs') return { moneda: 'VES', ubicacion: 'banco' };
  return { moneda: 'VES', ubicacion: 'efectivo' };
}

/**
 * Aplica un descuento a una factura de venta.
 *
 * - Reduce el total y, por lo tanto, la ganancia de la factura.
 * - Si queda saldo, la deuda baja.
 * - Si el cliente ya pagó de más, se puede registrar la devolución por caja.
 * No crea saldo a favor.
 */
export async function aplicarDescuentoFactura(data: AplicarDescuentoData) {
  const monto = redondear(Number(data.montoUsd) || 0, 4);
  if (monto <= 0) throw new Error('El descuento debe ser mayor a 0.');
  if (!data.motivo.trim()) throw new Error('Escribe el motivo del ajuste.');

  const fechaAjuste = data.fecha || new Date().toISOString();
  if (Number.isNaN(new Date(fechaAjuste).getTime())) {
    throw new Error('La fecha del ajuste no es válida.');
  }

  return db.transaction(async (tx) => {
    const facturas = await tx.select().from(factura).where(eq(factura.id, data.facturaId)).limit(1);
    const facturaActual = facturas[0];
    if (!facturaActual) throw new Error('La factura no existe.');
    if (facturaActual.estado === 'anulada') throw new Error('La factura está anulada.');
    if (facturaActual.tipo !== 'venta') {
      throw new Error('El ajuste por descuento aplica solo a facturas de venta.');
    }

    const totalActual = redondear(Number(facturaActual.totalUsd) || 0, 4);
    if (monto > totalActual + 0.0001) {
      throw new Error(
        `El descuento no puede superar el total de la factura ($${totalActual.toFixed(2)}).`
      );
    }

    const abonado = await tx
      .select({ total: sql<number>`COALESCE(SUM(monto_usd), 0)` })
      .from(abono)
      .where(and(eq(abono.facturaId, data.facturaId), eq(abono.anulado, false)));
    const totalAbonado = redondear(Number(abonado[0]?.total) || 0, 4);

    const nuevoTotal = redondear(Math.max(0, totalActual - monto), 4);
    const sobrepago = redondear(Math.max(0, totalAbonado - nuevoTotal), 4);
    const quedaPagada = totalAbonado >= nuevoTotal - 0.0001;

    const [ajuste] = await tx
      .insert(ajusteFactura)
      .values({
        facturaId: data.facturaId,
        montoUsd: monto,
        motivo: data.motivo.trim(),
        fecha: fechaAjuste,
        creadoEn: new Date().toISOString(),
      })
      .returning();

    await tx
      .update(factura)
      .set({ totalUsd: nuevoTotal, estado: quedaPagada ? 'pagada' : 'pendiente' })
      .where(eq(factura.id, data.facturaId));

    let devueltoUsd = 0;
    const destino = data.devolucion ?? 'ninguna';

    if (sobrepago > 0.0001 && destino !== 'ninguna') {
      const { moneda, ubicacion } = bolsilloDevolucion(destino);
      let tasaBs = 0;

      if (moneda === 'VES') {
        tasaBs = Number(facturaActual.tasaBsUsd) || 0;
        if (tasaBs <= 0) {
          const tasas = await tx
            .select()
            .from(tasaCambio)
            .orderBy(desc(tasaCambio.registradaEn), desc(tasaCambio.id))
            .limit(1);
          tasaBs = Number(tasas[0]?.tasaBsUsd) || 0;
        }
        if (tasaBs <= 0) {
          throw new Error('No hay una tasa registrada para devolver en bolívares.');
        }
      }

      const montoEnBolsillo = moneda === 'USD' ? sobrepago : redondear(sobrepago * tasaBs, 4);

      await tx.insert(cajaMovimiento).values({
        negocioId: facturaActual.negocioId,
        fecha: fechaAjuste,
        moneda,
        ubicacion,
        tipo: 'egreso',
        monto: montoEnBolsillo,
        montoUsdEquivalente: sobrepago,
        tasaId: null,
        referenciaTipo: 'ajuste',
        referenciaId: ajuste.id,
        nota: 'Devolución por ajuste de factura',
        creadoEn: new Date().toISOString(),
      });

      devueltoUsd = sobrepago;
    }

    return {
      ajuste,
      totalAnterior: totalActual,
      totalNuevo: nuevoTotal,
      sobrepago,
      devueltoUsd,
    };
  });
}

/** Ajustes aplicados a una factura, del más reciente al más antiguo. */
export async function listarAjustesFactura(facturaId: number) {
  return db
    .select()
    .from(ajusteFactura)
    .where(eq(ajusteFactura.facturaId, facturaId))
    .orderBy(desc(ajusteFactura.fecha), desc(ajusteFactura.id));
}
