import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from '../client';
import { cajaMovimiento, conversionMoneda, tasaCambio } from '../schema';
import { redondear } from '../../lib/numeros';
import { esCombinacionValida, type Moneda, type UbicacionCaja } from './cajaRepo';

export interface RegistrarConversionData {
  negocioId: number;
  monedaOrigen: Moneda;
  ubicacionOrigen: UbicacionCaja;
  monedaDestino: Moneda;
  ubicacionDestino: UbicacionCaja;
  montoEntrega: number;
  montoRecibe: number;
  nota?: string | null;
  /** Fecha de la conversión en ISO 8601. Por defecto, ahora. */
  fecha?: string;
}

/**
 * Registra un cambio de moneda entre dos bolsillos.
 *
 * La comisión se guarda como dato informativo: la caja ya refleja el monto
 * real entregado y recibido, por lo que registrar además un gasto duplicaría
 * la pérdida en el patrimonio.
 */
export async function registrarConversion(data: RegistrarConversionData) {
  if (!Number.isFinite(data.montoEntrega) || data.montoEntrega <= 0) {
    throw new Error('El monto entregado debe ser mayor a 0.');
  }
  if (!Number.isFinite(data.montoRecibe) || data.montoRecibe <= 0) {
    throw new Error('El monto recibido debe ser mayor a 0.');
  }
  if (data.monedaOrigen === data.monedaDestino && data.ubicacionOrigen === data.ubicacionDestino) {
    throw new Error('El bolsillo de origen y destino deben ser diferentes.');
  }
  if (!esCombinacionValida(data.monedaOrigen, data.ubicacionOrigen)) {
    throw new Error('La moneda de origen no coincide con el bolsillo.');
  }
  if (!esCombinacionValida(data.monedaDestino, data.ubicacionDestino)) {
    throw new Error('La moneda de destino no coincide con el bolsillo.');
  }

  const fechaActual = new Date().toISOString();
  const fechaMovimiento = data.fecha || fechaActual;
  if (Number.isNaN(new Date(fechaMovimiento).getTime())) {
    throw new Error('La fecha de la conversión no es válida.');
  }

  return db.transaction(async (tx) => {
    const tasas = await tx
      .select()
      .from(tasaCambio)
      .orderBy(desc(tasaCambio.registradaEn), desc(tasaCambio.id))
      .limit(1);
    const tasa = tasas[0];
    if (!tasa) throw new Error('No hay una tasa de cambio registrada.');

    const tasaValor = Number(tasa.tasaBsUsd) || 0;
    if (!Number.isFinite(tasaValor) || tasaValor <= 0) {
      throw new Error('La tasa de cambio registrada no es válida.');
    }

    const usdEntrega =
      data.monedaOrigen === 'USD' ? data.montoEntrega : data.montoEntrega / tasaValor;
    const usdRecibe =
      data.monedaDestino === 'USD' ? data.montoRecibe : data.montoRecibe / tasaValor;
    const comisionUsd = redondear(Math.max(0, usdEntrega - usdRecibe), 4);

    const saldos = await tx
      .select({
        total: sql<number>`COALESCE(SUM(CASE WHEN tipo IN ('ingreso', 'conversion_entrada') THEN monto ELSE -monto END), 0)`,
      })
      .from(cajaMovimiento)
      .where(
        and(
          eq(cajaMovimiento.negocioId, data.negocioId),
          eq(cajaMovimiento.moneda, data.monedaOrigen),
          eq(cajaMovimiento.ubicacion, data.ubicacionOrigen)
        )
      );

    const saldoOrigen = Number(saldos[0]?.total) || 0;
    if (saldoOrigen + 0.01 < data.montoEntrega) {
      throw new Error(
        `Saldo insuficiente en el bolsillo de origen. Disponible: ${saldoOrigen.toFixed(2)} ${data.monedaOrigen}.`
      );
    }

    const [conversion] = await tx
      .insert(conversionMoneda)
      .values({
        negocioId: data.negocioId,
        fecha: fechaMovimiento,
        monedaOrigen: data.monedaOrigen,
        ubicacionOrigen: data.ubicacionOrigen,
        monedaDestino: data.monedaDestino,
        ubicacionDestino: data.ubicacionDestino,
        montoEntrega: redondear(data.montoEntrega, 4),
        montoRecibe: redondear(data.montoRecibe, 4),
        tasaId: tasa.id,
        comisionUsd,
        nota: data.nota?.trim() || null,
        creadoEn: fechaActual,
      })
      .returning();

    await tx.insert(cajaMovimiento).values([
      {
        negocioId: data.negocioId,
        fecha: fechaMovimiento,
        moneda: data.monedaOrigen,
        ubicacion: data.ubicacionOrigen,
        tipo: 'conversion_salida',
        monto: redondear(data.montoEntrega, 4),
        montoUsdEquivalente: redondear(usdEntrega, 4),
        tasaId: tasa.id,
        referenciaTipo: 'conversion',
        referenciaId: conversion.id,
        nota: 'Cambio de moneda (entrega)',
        creadoEn: fechaActual,
      },
      {
        negocioId: data.negocioId,
        fecha: fechaMovimiento,
        moneda: data.monedaDestino,
        ubicacion: data.ubicacionDestino,
        tipo: 'conversion_entrada',
        monto: redondear(data.montoRecibe, 4),
        montoUsdEquivalente: redondear(usdRecibe, 4),
        tasaId: tasa.id,
        referenciaTipo: 'conversion',
        referenciaId: conversion.id,
        nota: 'Cambio de moneda (recibe)',
        creadoEn: fechaActual,
      },
    ]);

    return conversion;
  });
}

/** Historial de conversiones. */
export async function listarConversiones(negocioId: number, limite = 50) {
  return db
    .select()
    .from(conversionMoneda)
    .where(and(eq(conversionMoneda.negocioId, negocioId), eq(conversionMoneda.anulada, false)))
    .orderBy(desc(conversionMoneda.fecha), desc(conversionMoneda.id))
    .limit(limite);
}
