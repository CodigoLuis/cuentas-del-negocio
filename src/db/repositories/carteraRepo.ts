import { and, eq, inArray, sql } from 'drizzle-orm';
import { db } from '../client';
import { abono } from '../schema';
import { obtenerFacturasVenta } from './ventaRepo';

export interface CarteraFactura {
  id: number;
  numeroFactura: string | null;
  totalUsd: number;
  pagadoUsd: number;
  pagadoBs: number;
  saldoUsd: number;
}

export interface CarteraPersona {
  personaId: number;
  persona: string;
  facturas: CarteraFactura[];
  totalUsd: number;
  pagadoUsd: number;
  pagadoBs: number;
  saldoUsd: number;
}

/** Redondeo local a 4 decimales para los totales de cartera. */
function redondear4(valor: number): number {
  if (!Number.isFinite(valor)) return 0;
  return Math.round((valor + Number.EPSILON) * 10000) / 10000;
}

/**
 * Facturas de venta de un rango agrupadas por persona, con lo pagado en
 * dólares y bolívares y lo que sigue pendiente.
 */
export async function carteraPorRango(
  negocioId: number,
  desde: string,
  hasta: string
): Promise<CarteraPersona[]> {
  const facturas = await obtenerFacturasVenta(negocioId, { desde, hasta });
  const delDia = facturas;

  if (delDia.length === 0) return [];

  const ids = delDia.map((factura) => factura.id);
  const pagos = await db
    .select({
      facturaId: abono.facturaId,
      usd: sql<number>`COALESCE(SUM(monto_usd), 0)`,
      bs: sql<number>`COALESCE(SUM(monto_bs), 0)`,
    })
    .from(abono)
    .where(and(inArray(abono.facturaId, ids), eq(abono.anulado, false)))
    .groupBy(abono.facturaId);

  const pagosPorFactura = new Map(
    pagos.map((pago) => [pago.facturaId, { usd: Number(pago.usd) || 0, bs: Number(pago.bs) || 0 }])
  );

  const porPersona = new Map<number, CarteraPersona>();

  for (const factura of delDia) {
    const pago = pagosPorFactura.get(factura.id) ?? { usd: 0, bs: 0 };
    const total = redondear4(factura.total);
    const saldo = redondear4(Math.max(0, factura.saldo));
    const fila: CarteraFactura = {
      id: factura.id,
      numeroFactura: factura.numeroFactura,
      totalUsd: total,
      // Se usa total − saldo (la misma regla que el resto de la app) para que las
      // facturas de contado o con ajustes muestren lo pagado correctamente.
      pagadoUsd: redondear4(Math.max(0, total - saldo)),
      pagadoBs: redondear4(pago.bs),
      saldoUsd: saldo,
    };

    const actual = porPersona.get(factura.personaId) ?? {
      personaId: factura.personaId,
      persona: factura.cliente,
      facturas: [],
      totalUsd: 0,
      pagadoUsd: 0,
      pagadoBs: 0,
      saldoUsd: 0,
    };

    actual.facturas.push(fila);
    actual.totalUsd += fila.totalUsd;
    actual.pagadoUsd += fila.pagadoUsd;
    actual.pagadoBs += fila.pagadoBs;
    actual.saldoUsd += fila.saldoUsd;
    porPersona.set(factura.personaId, actual);
  }

  return Array.from(porPersona.values())
    .map((persona) => ({
      ...persona,
      totalUsd: Math.round(persona.totalUsd * 10000) / 10000,
      pagadoUsd: Math.round(persona.pagadoUsd * 10000) / 10000,
      pagadoBs: Math.round(persona.pagadoBs * 10000) / 10000,
      saldoUsd: Math.round(persona.saldoUsd * 10000) / 10000,
    }))
    .sort((a, b) => b.saldoUsd - a.saldoUsd);
}
