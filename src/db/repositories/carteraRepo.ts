import { and, eq, inArray, sql } from 'drizzle-orm';
import { db } from '../client';
import { abono } from '../schema';
import { fechaEnRango, rangoDia } from '../../lib/rangoFechas';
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

/**
 * Facturas de venta de una fecha agrupadas por persona, con lo pagado en
 * dólares y bolívares y lo que sigue pendiente.
 */
export async function carteraPorFecha(negocioId: number, fecha: string): Promise<CarteraPersona[]> {
  const facturas = await obtenerFacturasVenta(negocioId);
  const delDia = facturas.filter((factura) => fechaEnRango(factura.fecha, rangoDia(fecha)));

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
    const fila: CarteraFactura = {
      id: factura.id,
      numeroFactura: factura.numeroFactura,
      totalUsd: factura.total,
      pagadoUsd: pago.usd,
      pagadoBs: pago.bs,
      saldoUsd: Math.max(0, factura.saldo),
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
