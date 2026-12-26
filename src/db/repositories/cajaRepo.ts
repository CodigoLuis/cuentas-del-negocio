import { and, desc, eq, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/sqlite-core';
import { db } from '../client';
import { abono, cajaMovimiento, factura, persona, tasaCambio } from '../schema';
import { categoriaOrigenDinero } from '../../lib/origenDinero';
import { redondear } from '../../lib/numeros';

export type Moneda = 'USD' | 'VES';
export type UbicacionCaja = 'efectivo' | 'banco' | 'divisas';

export interface Bolsillos {
  divisasUsd: number;
  bancoVes: number;
  efectivoVes: number;
}

export type MovimientoCaja = typeof cajaMovimiento.$inferSelect;

/** Movimiento de caja con la factura y la persona asociadas (si el movimiento las tiene). */
export interface MovimientoCajaDetallado extends MovimientoCaja {
  facturaId: number | null;
  facturaNumero: string | null;
  facturaTipo: string | null;
  personaNombre: string | null;
}

const facturaAbono = alias(factura, 'factura_abono');
const facturaDirecta = alias(factura, 'factura_directa');
const personaAbono = alias(persona, 'persona_abono');
const personaDirecta = alias(persona, 'persona_directa');

/**
 * Consulta base de movimientos de caja con su factura asociada:
 * - `abono`: el movimiento apunta al abono y el abono a su factura (venta o compra).
 * - `compra`: el movimiento apunta directamente a la factura de compra.
 */
function consultaMovimientos() {
  return db
    .select({
      id: cajaMovimiento.id,
      negocioId: cajaMovimiento.negocioId,
      fecha: cajaMovimiento.fecha,
      moneda: cajaMovimiento.moneda,
      ubicacion: cajaMovimiento.ubicacion,
      tipo: cajaMovimiento.tipo,
      monto: cajaMovimiento.monto,
      tasaId: cajaMovimiento.tasaId,
      montoUsdEquivalente: cajaMovimiento.montoUsdEquivalente,
      referenciaTipo: cajaMovimiento.referenciaTipo,
      referenciaId: cajaMovimiento.referenciaId,
      nota: cajaMovimiento.nota,
      creadoEn: cajaMovimiento.creadoEn,
      facturaId: sql<number | null>`COALESCE(${facturaAbono.id}, ${facturaDirecta.id})`,
      facturaNumero: sql<
        string | null
      >`COALESCE(${facturaAbono.numeroFactura}, ${facturaDirecta.numeroFactura})`,
      facturaTipo: sql<string | null>`COALESCE(${facturaAbono.tipo}, ${facturaDirecta.tipo})`,
      personaNombre: sql<string | null>`COALESCE(${personaAbono.nombre}, ${personaDirecta.nombre})`,
    })
    .from(cajaMovimiento)
    .leftJoin(
      abono,
      and(eq(cajaMovimiento.referenciaTipo, 'abono'), eq(cajaMovimiento.referenciaId, abono.id))
    )
    .leftJoin(facturaAbono, eq(abono.facturaId, facturaAbono.id))
    .leftJoin(
      facturaDirecta,
      and(
        eq(cajaMovimiento.referenciaTipo, 'compra'),
        eq(cajaMovimiento.referenciaId, facturaDirecta.id)
      )
    )
    .leftJoin(personaAbono, eq(personaAbono.id, facturaAbono.personaId))
    .leftJoin(personaDirecta, eq(personaDirecta.id, facturaDirecta.personaId));
}

const TIPOS_ENTRADA = ['ingreso', 'conversion_entrada'];

/** Indica si un movimiento suma (entrada) o resta (salida) al bolsillo. */
export function esEntrada(tipo: string): boolean {
  return TIPOS_ENTRADA.includes(tipo);
}

/** Valida que la moneda y el bolsillo formen una combinación real. */
export function esCombinacionValida(moneda: Moneda, ubicacion: UbicacionCaja): boolean {
  if (moneda === 'USD') return ubicacion === 'divisas';
  return ubicacion === 'efectivo' || ubicacion === 'banco';
}

/**
 * Saldos de los tres bolsillos del negocio.
 * Los montos en bolívares se devuelven en VES; el equivalente en USD se
 * calcula en la capa de presentación con la tasa vigente.
 */
export async function obtenerBolsillos(negocioId: number): Promise<Bolsillos> {
  const filas = await db
    .select({
      moneda: cajaMovimiento.moneda,
      ubicacion: cajaMovimiento.ubicacion,
      total: sql<number>`COALESCE(SUM(CASE WHEN tipo IN ('ingreso', 'conversion_entrada') THEN monto ELSE -monto END), 0)`,
    })
    .from(cajaMovimiento)
    .where(eq(cajaMovimiento.negocioId, negocioId))
    .groupBy(cajaMovimiento.moneda, cajaMovimiento.ubicacion);

  const bolsillos: Bolsillos = { divisasUsd: 0, bancoVes: 0, efectivoVes: 0 };

  for (const fila of filas) {
    const total = Number(fila.total) || 0;
    if (fila.moneda === 'USD' && fila.ubicacion === 'divisas') {
      bolsillos.divisasUsd += total;
    } else if (fila.moneda === 'VES' && fila.ubicacion === 'banco') {
      bolsillos.bancoVes += total;
    } else if (fila.moneda === 'VES' && fila.ubicacion === 'efectivo') {
      bolsillos.efectivoVes += total;
    }
  }

  return bolsillos;
}

/** Saldo de un bolsillo concreto. */
export async function obtenerSaldoBolsillo(
  negocioId: number,
  moneda: Moneda,
  ubicacion: UbicacionCaja
): Promise<number> {
  const filas = await db
    .select({
      total: sql<number>`COALESCE(SUM(CASE WHEN tipo IN ('ingreso', 'conversion_entrada') THEN monto ELSE -monto END), 0)`,
    })
    .from(cajaMovimiento)
    .where(
      and(
        eq(cajaMovimiento.negocioId, negocioId),
        eq(cajaMovimiento.moneda, moneda),
        eq(cajaMovimiento.ubicacion, ubicacion)
      )
    );

  return Number(filas[0]?.total) || 0;
}

/** Últimos movimientos de caja del negocio con su factura asociada. */
export async function listarMovimientos(
  negocioId: number,
  limite = 100
): Promise<MovimientoCajaDetallado[]> {
  return consultaMovimientos()
    .where(eq(cajaMovimiento.negocioId, negocioId))
    .orderBy(desc(cajaMovimiento.fecha), desc(cajaMovimiento.id))
    .limit(limite);
}

export interface FiltroMovimientosCaja {
  /** Fecha inicial `aaaa-mm-dd`, o `null` para sin límite. */
  desde?: string | null;
  /** Fecha final `aaaa-mm-dd`, o `null` para sin límite. */
  hasta?: string | null;
  limite?: number;
}

/** Movimientos de caja filtrados por fecha local, del más reciente al más antiguo. */
export async function listarMovimientosFiltrados(
  negocioId: number,
  filtro: FiltroMovimientosCaja
): Promise<MovimientoCajaDetallado[]> {
  const condiciones = [eq(cajaMovimiento.negocioId, negocioId)];

  if (filtro.desde) {
    condiciones.push(sql`date(${cajaMovimiento.fecha}, 'localtime') >= ${filtro.desde}`);
  }
  if (filtro.hasta) {
    condiciones.push(sql`date(${cajaMovimiento.fecha}, 'localtime') <= ${filtro.hasta}`);
  }

  return consultaMovimientos()
    .where(and(...condiciones))
    .orderBy(desc(cajaMovimiento.fecha), desc(cajaMovimiento.id))
    .limit(filtro.limite ?? 100);
}

export interface TotalesMovimientoCaja {
  entradasUsd: number;
  salidasUsd: number;
  cantidad: number;
}

/**
 * Totales de entradas y salidas (equivalente en USD) de todo el período,
 * sin el límite de filas de la lista. Usa la fecha local del movimiento.
 */
export async function totalesMovimientosPeriodo(
  negocioId: number,
  desde: string | null,
  hasta: string | null
): Promise<TotalesMovimientoCaja> {
  const filtros = [eq(cajaMovimiento.negocioId, negocioId)];
  if (desde) filtros.push(sql`date(${cajaMovimiento.fecha}, 'localtime') >= ${desde}`);
  if (hasta) filtros.push(sql`date(${cajaMovimiento.fecha}, 'localtime') <= ${hasta}`);

  const [fila] = await db
    .select({
      entradas: sql<number>`COALESCE(SUM(CASE WHEN tipo IN ('ingreso', 'conversion_entrada') THEN COALESCE(monto_usd_equivalente, 0) ELSE 0 END), 0)`,
      salidas: sql<number>`COALESCE(SUM(CASE WHEN tipo NOT IN ('ingreso', 'conversion_entrada') THEN COALESCE(monto_usd_equivalente, 0) ELSE 0 END), 0)`,
      cantidad: sql<number>`COUNT(*)`,
    })
    .from(cajaMovimiento)
    .where(and(...filtros));

  return {
    entradasUsd: redondear(Number(fila?.entradas) || 0, 4),
    salidasUsd: redondear(Number(fila?.salidas) || 0, 4),
    cantidad: Number(fila?.cantidad) || 0,
  };
}

export interface IngresoManualData {
  negocioId: number;
  monto: number;
  moneda: Moneda;
  ubicacion: UbicacionCaja;
  fecha?: string;
  nota?: string | null;
}

/**
 * Registra dinero que entra a la caja sin estar asociado a una factura:
 * un aporte, un cobro olvidado, una transferencia recibida, etc.
 * El movimiento queda en el historial y aumenta el saldo del bolsillo.
 */
export async function registrarIngresoManual(data: IngresoManualData): Promise<number> {
  const monto = Number(data.monto);
  if (!Number.isFinite(monto) || monto <= 0) {
    throw new Error('El monto del ingreso debe ser mayor a 0.');
  }
  if (!esCombinacionValida(data.moneda, data.ubicacion)) {
    throw new Error('La moneda y el bolsillo seleccionados no coinciden.');
  }

  const fecha = data.fecha ?? new Date().toISOString();
  if (Number.isNaN(new Date(fecha).getTime())) {
    throw new Error('La fecha del ingreso no es válida.');
  }

  const tasas = await db
    .select()
    .from(tasaCambio)
    .orderBy(desc(tasaCambio.registradaEn), desc(tasaCambio.id))
    .limit(1);
  const tasa = tasas[0];
  if (!tasa) throw new Error('No hay una tasa de cambio registrada.');

  const tasaBsUsd = Number(tasa.tasaBsUsd) || 0;
  if (tasaBsUsd <= 0) throw new Error('La tasa de cambio registrada no es válida.');

  const montoRedondeado = redondear(monto, 4);
  const montoUsdEquivalente =
    data.moneda === 'USD' ? montoRedondeado : redondear(montoRedondeado / tasaBsUsd, 4);

  const [movimiento] = await db
    .insert(cajaMovimiento)
    .values({
      negocioId: data.negocioId,
      fecha,
      moneda: data.moneda,
      ubicacion: data.ubicacion,
      tipo: 'ingreso',
      monto: montoRedondeado,
      tasaId: tasa.id,
      montoUsdEquivalente,
      referenciaTipo: 'ingreso_manual',
      referenciaId: null,
      nota: data.nota?.trim() || null,
      creadoEn: new Date().toISOString(),
    })
    .returning({ id: cajaMovimiento.id });

  return movimiento.id;
}

export interface OrigenDineroFila {
  origen: string;
  entradasUsd: number;
  salidasUsd: number;
  entradasBs: number;
  salidasBs: number;
}

/**
 * Agrupa los movimientos de caja por origen para responder de dónde viene y
 * a dónde va el dinero. Las conversiones se muestran aparte porque no son
 * ingreso ni gasto.
 */
export async function resumenOrigenDinero(
  negocioId: number,
  desde: string | null,
  hasta: string | null
): Promise<OrigenDineroFila[]> {
  const filtros = [eq(cajaMovimiento.negocioId, negocioId)];
  // Fecha local, igual que el listado de movimientos, para que ambos coincidan.
  if (desde) filtros.push(sql`date(${cajaMovimiento.fecha}, 'localtime') >= ${desde}`);
  if (hasta) filtros.push(sql`date(${cajaMovimiento.fecha}, 'localtime') <= ${hasta}`);

  const movimientos = await db
    .select({
      tipo: cajaMovimiento.tipo,
      moneda: cajaMovimiento.moneda,
      monto: cajaMovimiento.monto,
      montoUsdEquivalente: cajaMovimiento.montoUsdEquivalente,
      referenciaTipo: cajaMovimiento.referenciaTipo,
      facturaTipo: factura.tipo,
    })
    .from(cajaMovimiento)
    .leftJoin(
      abono,
      and(eq(cajaMovimiento.referenciaTipo, 'abono'), eq(cajaMovimiento.referenciaId, abono.id))
    )
    .leftJoin(factura, eq(abono.facturaId, factura.id))
    .where(and(...filtros));

  const mapa = new Map<string, OrigenDineroFila>();

  for (const movimiento of movimientos) {
    const entrada = esEntrada(movimiento.tipo);
    const origen = categoriaOrigenDinero(
      movimiento.tipo,
      movimiento.referenciaTipo,
      movimiento.facturaTipo
    );

    const fila = mapa.get(origen) ?? {
      origen,
      entradasUsd: 0,
      salidasUsd: 0,
      entradasBs: 0,
      salidasBs: 0,
    };

    const monto = Number(movimiento.monto) || 0;
    const usd = Number(movimiento.montoUsdEquivalente) || (movimiento.moneda === 'USD' ? monto : 0);

    if (entrada) {
      fila.entradasUsd += usd;
      if (movimiento.moneda === 'VES') fila.entradasBs += monto;
    } else {
      fila.salidasUsd += usd;
      if (movimiento.moneda === 'VES') fila.salidasBs += monto;
    }

    mapa.set(origen, fila);
  }

  return Array.from(mapa.values())
    .map((fila) => ({
      ...fila,
      entradasUsd: redondear(fila.entradasUsd, 4),
      salidasUsd: redondear(fila.salidasUsd, 4),
      entradasBs: redondear(fila.entradasBs, 4),
      salidasBs: redondear(fila.salidasBs, 4),
    }))
    .sort((a, b) => b.entradasUsd + b.salidasUsd - (a.entradasUsd + a.salidasUsd));
}
