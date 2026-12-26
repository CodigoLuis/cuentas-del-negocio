import { and, eq, inArray, sql } from 'drizzle-orm';
import { db } from '../client';
import {
  abono,
  ajusteFactura,
  cajaMovimiento,
  conversionMoneda,
  factura,
  facturaItem,
  gastoOperativo,
  gastoPersonal,
  loteConsumo,
  merma,
} from '../schema';
import { esEntrada } from './cajaRepo';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Inserta movimientos inversos en caja para anular una operación sin borrar
 * el historial original. Un ingreso se compensa con un egreso y viceversa.
 */
async function revertirMovimientos(
  tx: Tx,
  negocioId: number,
  referenciaTipo: string,
  referenciaIds: number[],
  nota: string
) {
  if (referenciaIds.length === 0) return;

  const movimientos = await tx
    .select()
    .from(cajaMovimiento)
    .where(
      and(
        eq(cajaMovimiento.referenciaTipo, referenciaTipo),
        inArray(cajaMovimiento.referenciaId, referenciaIds)
      )
    );

  const fecha = new Date().toISOString();

  for (const movimiento of movimientos) {
    await tx.insert(cajaMovimiento).values({
      negocioId,
      fecha,
      moneda: movimiento.moneda,
      ubicacion: movimiento.ubicacion,
      tipo: esEntrada(movimiento.tipo) ? 'egreso' : 'ingreso',
      monto: movimiento.monto,
      tasaId: movimiento.tasaId,
      montoUsdEquivalente: movimiento.montoUsdEquivalente,
      referenciaTipo: 'anulacion',
      referenciaId: movimiento.id,
      nota,
      creadoEn: fecha,
    });
  }
}

async function revertirAbonos(tx: Tx, negocioId: number, facturaId: number) {
  const abonos = await tx
    .select({ id: abono.id })
    .from(abono)
    .where(and(eq(abono.facturaId, facturaId), eq(abono.anulado, false)));

  const ids = abonos.map((fila) => fila.id);
  if (ids.length === 0) return;

  await revertirMovimientos(tx, negocioId, 'abono', ids, 'Anulación de abono');
  await tx.update(abono).set({ anulado: true }).where(inArray(abono.id, ids));
}

/** Anula una venta: libera lotes FIFO y revierte sus abonos y movimientos de caja. */
export async function anularVenta(negocioId: number, facturaId: number): Promise<void> {
  await db.transaction(async (tx) => {
    const filas = await tx
      .select()
      .from(factura)
      .where(and(eq(factura.id, facturaId), eq(factura.negocioId, negocioId)))
      .limit(1);
    const venta = filas[0];
    if (!venta || venta.tipo !== 'venta') throw new Error('La venta no existe.');
    if (venta.estado === 'anulada') throw new Error('La venta ya está anulada.');

    const items = await tx
      .select({ id: facturaItem.id })
      .from(facturaItem)
      .where(eq(facturaItem.facturaId, facturaId));

    if (items.length > 0) {
      await tx.delete(loteConsumo).where(
        inArray(
          loteConsumo.facturaItemVentaId,
          items.map((item) => item.id)
        )
      );
    }

    // Si hubo un descuento con devolución de dinero, esa salida también se revierte:
    // al anular la venta completa la caja debe quedar como antes de la operación.
    const ajustes = await tx
      .select({ id: ajusteFactura.id })
      .from(ajusteFactura)
      .where(eq(ajusteFactura.facturaId, facturaId));
    if (ajustes.length > 0) {
      await revertirMovimientos(
        tx,
        negocioId,
        'ajuste',
        ajustes.map((ajuste) => ajuste.id),
        'Anulación de devolución por ajuste'
      );
    }

    await revertirAbonos(tx, negocioId, facturaId);
    await tx.update(factura).set({ estado: 'anulada' }).where(eq(factura.id, facturaId));
  });
}

/** Anula una compra si su mercancía todavía no fue vendida ni mermada. */
export async function anularCompra(negocioId: number, facturaId: number): Promise<void> {
  await db.transaction(async (tx) => {
    const filas = await tx
      .select()
      .from(factura)
      .where(and(eq(factura.id, facturaId), eq(factura.negocioId, negocioId)))
      .limit(1);
    const compra = filas[0];
    if (!compra || compra.tipo !== 'compra') throw new Error('La compra no existe.');
    if (compra.estado === 'anulada') throw new Error('La compra ya está anulada.');

    const items = await tx
      .select({ id: facturaItem.id })
      .from(facturaItem)
      .where(eq(facturaItem.facturaId, facturaId));

    if (items.length > 0) {
      const ids = items.map((item) => item.id);
      const consumos = await tx
        .select({ id: loteConsumo.id })
        .from(loteConsumo)
        .where(inArray(loteConsumo.facturaItemCompraId, ids))
        .limit(1);
      if (consumos.length > 0) {
        throw new Error(
          'No se puede anular: parte de esta mercancía ya fue vendida. Anula primero esas ventas.'
        );
      }

      const mermas = await tx
        .select({ id: merma.id })
        .from(merma)
        .where(and(inArray(merma.facturaItemCompraId, ids), eq(merma.anulada, false)))
        .limit(1);
      if (mermas.length > 0) {
        throw new Error(
          'No se puede anular: parte de esta mercancía ya fue registrada como merma. Anula primero esas mermas.'
        );
      }
    }

    await revertirMovimientos(tx, negocioId, 'compra', [facturaId], 'Anulación de compra');
    await revertirAbonos(tx, negocioId, facturaId);
    await tx.update(factura).set({ estado: 'anulada' }).where(eq(factura.id, facturaId));
  });
}

/** Anula un abono, revierte su entrada/salida de caja y recalcula el estado. */
export async function anularAbono(negocioId: number, abonoId: number): Promise<void> {
  await db.transaction(async (tx) => {
    const filas = await tx
      .select({ abono, factura })
      .from(abono)
      .innerJoin(factura, eq(abono.facturaId, factura.id))
      .where(eq(abono.id, abonoId))
      .limit(1);

    const registro = filas[0];
    if (!registro || registro.factura.negocioId !== negocioId) {
      throw new Error('El abono no existe.');
    }
    if (registro.abono.anulado) throw new Error('El abono ya está anulado.');

    await revertirMovimientos(tx, negocioId, 'abono', [abonoId], 'Anulación de abono');
    await tx.update(abono).set({ anulado: true }).where(eq(abono.id, abonoId));

    if (registro.factura.estado !== 'anulada') {
      const [totales] = await tx
        .select({ total: sql<number>`COALESCE(SUM(${abono.montoUsd}), 0)` })
        .from(abono)
        .where(and(eq(abono.facturaId, registro.factura.id), eq(abono.anulado, false)));

      const abonado = Number(totales?.total) || 0;
      const totalFactura = Number(registro.factura.totalUsd) || 0;
      await tx
        .update(factura)
        .set({ estado: abonado + 0.0001 >= totalFactura ? 'pagada' : 'pendiente' })
        .where(eq(factura.id, registro.factura.id));
    }
  });
}

/** Anula un gasto operativo o personal y revierte su salida de caja. */
export async function anularGasto(
  negocioId: number,
  tipo: 'operativo' | 'personal',
  gastoId: number
): Promise<void> {
  await db.transaction(async (tx) => {
    if (tipo === 'operativo') {
      const filas = await tx
        .select()
        .from(gastoOperativo)
        .where(and(eq(gastoOperativo.id, gastoId), eq(gastoOperativo.negocioId, negocioId)))
        .limit(1);
      if (!filas[0]) throw new Error('El gasto no existe.');
      if (filas[0].anulado) throw new Error('El gasto ya está anulado.');
      await revertirMovimientos(tx, negocioId, 'gasto_operativo', [gastoId], 'Anulación de gasto');
      await tx.update(gastoOperativo).set({ anulado: true }).where(eq(gastoOperativo.id, gastoId));
      return;
    }

    const filas = await tx
      .select()
      .from(gastoPersonal)
      .where(and(eq(gastoPersonal.id, gastoId), eq(gastoPersonal.negocioId, negocioId)))
      .limit(1);
    if (!filas[0]) throw new Error('El gasto no existe.');
    if (filas[0].anulado) throw new Error('El gasto ya está anulado.');
    await revertirMovimientos(tx, negocioId, 'gasto_personal', [gastoId], 'Anulación de gasto');
    await tx.update(gastoPersonal).set({ anulado: true }).where(eq(gastoPersonal.id, gastoId));
  });
}

/** Anula una conversión y compensa sus dos movimientos de caja. */
export async function anularConversion(negocioId: number, conversionId: number): Promise<void> {
  await db.transaction(async (tx) => {
    const filas = await tx
      .select()
      .from(conversionMoneda)
      .where(and(eq(conversionMoneda.id, conversionId), eq(conversionMoneda.negocioId, negocioId)))
      .limit(1);
    if (!filas[0]) throw new Error('La conversión no existe.');
    if (filas[0].anulada) throw new Error('La conversión ya está anulada.');

    await revertirMovimientos(
      tx,
      negocioId,
      'conversion',
      [conversionId],
      'Anulación de cambio de moneda'
    );
    await tx
      .update(conversionMoneda)
      .set({ anulada: true })
      .where(eq(conversionMoneda.id, conversionId));
  });
}
