import { and, desc, eq, gte, lt, sql, type SQL } from 'drizzle-orm';
import { db } from '../client';
import { cajaMovimiento, gastoOperativo, gastoPersonal, tasaCambio } from '../schema';
import { redondear } from '../../lib/numeros';
import { esCombinacionValida, type Moneda, type UbicacionCaja } from './cajaRepo';

export type TipoGasto = 'operativo' | 'personal';

export interface RegistrarGastoData {
  negocioId: number;
  tipo: TipoGasto;
  fecha?: string;
  categoria: string;
  montoUsd: number;
  /** Monto exacto en bolívares cuando el gasto se captura en VES. */
  montoBs?: number;
  moneda: Moneda;
  ubicacionCaja: UbicacionCaja;
  nota?: string | null;
}

export interface GastoListado {
  id: number;
  tipo: TipoGasto;
  fecha: string;
  categoria: string;
  montoUsd: number;
  montoBs: number;
  moneda: string;
  ubicacionCaja: string;
  nota: string | null;
}

/** Registra un gasto y su salida de caja en una sola transacción. */
export async function registrarGasto(data: RegistrarGastoData) {
  if (!Number.isFinite(data.montoUsd) || data.montoUsd <= 0) {
    throw new Error('El monto del gasto debe ser mayor a 0.');
  }
  if (!data.categoria.trim()) {
    throw new Error('Debes indicar una categoría para el gasto.');
  }
  if (!esCombinacionValida(data.moneda, data.ubicacionCaja)) {
    throw new Error('La moneda y el bolsillo seleccionados no coinciden.');
  }

  const fechaActual = data.fecha || new Date().toISOString();

  return db.transaction(async (tx) => {
    const tasas = await tx
      .select()
      .from(tasaCambio)
      .orderBy(desc(tasaCambio.registradaEn), desc(tasaCambio.id))
      .limit(1);
    const tasa = tasas[0];
    if (!tasa) throw new Error('No hay una tasa de cambio registrada.');

    const tasaBsUsd = Number(tasa.tasaBsUsd) || 0;
    if (tasaBsUsd <= 0) throw new Error('La tasa de cambio registrada no es válida.');

    // Si el gasto se capturó en bolívares, respetamos el monto exacto que
    // escribió la persona; el equivalente en USD se recalcula con la tasa vigente.
    const montoBsCapturado =
      data.moneda === 'VES' && typeof data.montoBs === 'number' && Number.isFinite(data.montoBs)
        ? data.montoBs
        : null;
    const montoBs =
      montoBsCapturado !== null
        ? redondear(montoBsCapturado, 4)
        : redondear(data.montoUsd * tasaBsUsd, 4);
    const montoUsd =
      montoBsCapturado !== null ? redondear(montoBs / tasaBsUsd, 4) : redondear(data.montoUsd, 4);
    if (montoUsd <= 0 || montoBs <= 0) {
      throw new Error('El monto del gasto debe ser mayor a 0.');
    }
    const montoEnBolsillo = data.moneda === 'USD' ? montoUsd : montoBs;

    const saldos = await tx
      .select({
        total: sql<number>`COALESCE(SUM(CASE WHEN tipo IN ('ingreso', 'conversion_entrada') THEN monto ELSE -monto END), 0)`,
      })
      .from(cajaMovimiento)
      .where(
        and(
          eq(cajaMovimiento.negocioId, data.negocioId),
          eq(cajaMovimiento.moneda, data.moneda),
          eq(cajaMovimiento.ubicacion, data.ubicacionCaja)
        )
      );

    const saldo = Number(saldos[0]?.total) || 0;
    if (saldo + 0.01 < montoEnBolsillo) {
      throw new Error(
        `Saldo insuficiente en ${data.ubicacionCaja}. Disponible: ${saldo.toFixed(2)} ${data.moneda}.`
      );
    }

    let gastoId: number;

    if (data.tipo === 'operativo') {
      const [gasto] = await tx
        .insert(gastoOperativo)
        .values({
          negocioId: data.negocioId,
          fecha: fechaActual,
          categoria: data.categoria.trim(),
          montoUsd,
          moneda: data.moneda,
          ubicacionCaja: data.ubicacionCaja,
          tasaId: tasa.id,
          montoBs,
          nota: data.nota?.trim() || null,
          anulado: false,
          creadoEn: new Date().toISOString(),
        })
        .returning();
      gastoId = gasto.id;
    } else {
      const [gasto] = await tx
        .insert(gastoPersonal)
        .values({
          negocioId: data.negocioId,
          fecha: fechaActual,
          montoUsd,
          moneda: data.moneda,
          ubicacionCaja: data.ubicacionCaja,
          tasaId: tasa.id,
          montoBs,
          categoria: data.categoria.trim(),
          nota: data.nota?.trim() || null,
          anulado: false,
          creadoEn: new Date().toISOString(),
        })
        .returning();
      gastoId = gasto.id;
    }

    await tx.insert(cajaMovimiento).values({
      negocioId: data.negocioId,
      fecha: fechaActual,
      moneda: data.moneda,
      ubicacion: data.ubicacionCaja,
      tipo: 'egreso',
      monto: redondear(montoEnBolsillo, 4),
      montoUsdEquivalente: montoUsd,
      tasaId: tasa.id,
      referenciaTipo: data.tipo === 'operativo' ? 'gasto_operativo' : 'gasto_personal',
      referenciaId: gastoId,
      nota: data.categoria.trim(),
      creadoEn: new Date().toISOString(),
    });

    return { id: gastoId, tipo: data.tipo };
  });
}

/** Gastos de un tipo, del más reciente al más antiguo. */
export async function listarGastos(
  negocioId: number,
  tipo: TipoGasto,
  limite = 100
): Promise<GastoListado[]> {
  if (tipo === 'operativo') {
    const filas = await db
      .select()
      .from(gastoOperativo)
      .where(and(eq(gastoOperativo.negocioId, negocioId), eq(gastoOperativo.anulado, false)))
      .orderBy(desc(gastoOperativo.fecha), desc(gastoOperativo.id))
      .limit(limite);

    return filas.map((fila) => ({
      id: fila.id,
      tipo: 'operativo' as const,
      fecha: fila.fecha,
      categoria: fila.categoria,
      montoUsd: Number(fila.montoUsd) || 0,
      montoBs: Number(fila.montoBs) || 0,
      moneda: fila.moneda,
      ubicacionCaja: fila.ubicacionCaja,
      nota: fila.nota,
    }));
  }

  const filas = await db
    .select()
    .from(gastoPersonal)
    .where(and(eq(gastoPersonal.negocioId, negocioId), eq(gastoPersonal.anulado, false)))
    .orderBy(desc(gastoPersonal.fecha), desc(gastoPersonal.id))
    .limit(limite);

  return filas.map((fila) => ({
    id: fila.id,
    tipo: 'personal' as const,
    fecha: fila.fecha,
    categoria: fila.categoria || 'Personal',
    montoUsd: Number(fila.montoUsd) || 0,
    montoBs: Number(fila.montoBs) || 0,
    moneda: fila.moneda,
    ubicacionCaja: fila.ubicacionCaja,
    nota: fila.nota,
  }));
}

/** Gastos operativos y personales de un rango, sin límite de filas. */
export async function listarGastosRango(
  negocioId: number,
  desde: string | null,
  hasta: string | null
): Promise<GastoListado[]> {
  const condicionesOperativos: SQL[] = [
    eq(gastoOperativo.negocioId, negocioId),
    eq(gastoOperativo.anulado, false),
  ];
  const condicionesPersonales: SQL[] = [
    eq(gastoPersonal.negocioId, negocioId),
    eq(gastoPersonal.anulado, false),
  ];

  if (desde) {
    condicionesOperativos.push(sql`date(${gastoOperativo.fecha}, 'localtime') >= ${desde}`);
    condicionesPersonales.push(sql`date(${gastoPersonal.fecha}, 'localtime') >= ${desde}`);
  }
  if (hasta) {
    condicionesOperativos.push(sql`date(${gastoOperativo.fecha}, 'localtime') <= ${hasta}`);
    condicionesPersonales.push(sql`date(${gastoPersonal.fecha}, 'localtime') <= ${hasta}`);
  }

  const [operativos, personales] = await Promise.all([
    db
      .select()
      .from(gastoOperativo)
      .where(and(...condicionesOperativos))
      .orderBy(desc(gastoOperativo.fecha), desc(gastoOperativo.id)),
    db
      .select()
      .from(gastoPersonal)
      .where(and(...condicionesPersonales))
      .orderBy(desc(gastoPersonal.fecha), desc(gastoPersonal.id)),
  ]);

  const filas: GastoListado[] = [
    ...operativos.map((fila) => ({
      id: fila.id,
      tipo: 'operativo' as const,
      fecha: fila.fecha,
      categoria: fila.categoria,
      montoUsd: Number(fila.montoUsd) || 0,
      montoBs: Number(fila.montoBs) || 0,
      moneda: fila.moneda,
      ubicacionCaja: fila.ubicacionCaja,
      nota: fila.nota,
    })),
    ...personales.map((fila) => ({
      id: fila.id,
      tipo: 'personal' as const,
      fecha: fila.fecha,
      categoria: fila.categoria || 'Personal',
      montoUsd: Number(fila.montoUsd) || 0,
      montoBs: Number(fila.montoBs) || 0,
      moneda: fila.moneda,
      ubicacionCaja: fila.ubicacionCaja,
      nota: fila.nota,
    })),
  ];

  return filas.sort((a, b) => b.fecha.localeCompare(a.fecha));
}

/** Totales de gastos operativos y personales, opcionalmente desde una fecha. */
export async function totalesGastos(negocioId: number, desde?: string) {
  const filtroOperativo = [
    eq(gastoOperativo.negocioId, negocioId),
    eq(gastoOperativo.anulado, false),
  ];
  const filtroPersonal = [eq(gastoPersonal.negocioId, negocioId), eq(gastoPersonal.anulado, false)];

  if (desde) {
    filtroOperativo.push(gte(gastoOperativo.fecha, desde));
    filtroPersonal.push(gte(gastoPersonal.fecha, desde));
  }

  const [operativos] = await db
    .select({ total: sql<number>`COALESCE(SUM(monto_usd), 0)` })
    .from(gastoOperativo)
    .where(and(...filtroOperativo));

  const [personales] = await db
    .select({ total: sql<number>`COALESCE(SUM(monto_usd), 0)` })
    .from(gastoPersonal)
    .where(and(...filtroPersonal));

  return {
    operativosUsd: Number(operativos?.total) || 0,
    personalesUsd: Number(personales?.total) || 0,
  };
}

function diaSiguiente(dia: string): string {
  const fecha = new Date(`${dia}T12:00:00`);
  if (Number.isNaN(fecha.getTime())) return dia;
  fecha.setDate(fecha.getDate() + 1);
  const anio = fecha.getFullYear();
  const mes = String(fecha.getMonth() + 1).padStart(2, '0');
  const numero = String(fecha.getDate()).padStart(2, '0');
  return `${anio}-${mes}-${numero}`;
}

/** Gastos operativos y personales de un día exacto. */
export async function gastosDelDia(negocioId: number, dia: string) {
  const hasta = diaSiguiente(dia);
  const rango = (columna: typeof gastoOperativo.fecha) => [gte(columna, dia), lt(columna, hasta)];

  const [operativos] = await db
    .select({ total: sql<number>`COALESCE(SUM(monto_usd), 0)` })
    .from(gastoOperativo)
    .where(
      and(
        eq(gastoOperativo.negocioId, negocioId),
        eq(gastoOperativo.anulado, false),
        ...rango(gastoOperativo.fecha)
      )
    );

  const [personales] = await db
    .select({ total: sql<number>`COALESCE(SUM(monto_usd), 0)` })
    .from(gastoPersonal)
    .where(
      and(
        eq(gastoPersonal.negocioId, negocioId),
        eq(gastoPersonal.anulado, false),
        gte(gastoPersonal.fecha, dia),
        lt(gastoPersonal.fecha, hasta)
      )
    );

  return {
    operativosUsd: Number(operativos?.total) || 0,
    personalesUsd: Number(personales?.total) || 0,
  };
}
