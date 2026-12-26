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
  /** Varias referencias asociadas a un mismo monto (pago móvil/transferencia). */
  referencias?: string[];
  nota?: string | null;
  /** Fecha del abono en ISO 8601. Por defecto, ahora. */
  fecha?: string;
  /** Tasa exacta de este pago. Si no se indica, se usa la global vigente. */
  tasaBsUsd?: number;
}

/** Un pago dentro de un lote cargado de una sola vez. */
export interface PagoLoteData {
  metodo: MetodoPago;
  montoUsd: number;
  referencia?: string | null;
  nota?: string | null;
}

export interface RegistrarAbonosLoteData {
  facturaId: number;
  /** Fecha de todos los pagos del lote. */
  fecha?: string;
  /** Tasa del día del lote. */
  tasaBsUsd?: number;
  /** Identificador para agrupar los abonos creados juntos. */
  grupoPago: string;
  pagos: PagoLoteData[];
}

function resolverBolsillo(metodo: MetodoPago): {
  moneda: 'USD' | 'VES';
  ubicacion: 'efectivo' | 'banco' | 'divisas';
} {
  if (metodo === 'divisas') return { moneda: 'USD', ubicacion: 'divisas' };
  if (metodo === 'banco' || metodo === 'pago_movil') return { moneda: 'VES', ubicacion: 'banco' };
  return { moneda: 'VES', ubicacion: 'efectivo' };
}

/** Separa las referencias guardadas en un abono (pueden venir unidas por "·"). */
function separarReferencias(texto: string | null | undefined): string[] {
  return (texto ?? '')
    .split('·')
    .map((parte) => parte.trim())
    .filter(Boolean);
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

    const referenciasNuevas = (data.referencias ?? []).map((ref) => ref.trim()).filter(Boolean);
    if (referenciasNuevas.length > 0) {
      const existentes = await tx
        .select({ referencia: abono.referencia })
        .from(abono)
        .where(and(eq(abono.facturaId, data.facturaId), eq(abono.anulado, false)));

      const usadas = new Set<string>();
      for (const fila of existentes) {
        for (const ref of separarReferencias(fila.referencia)) {
          usadas.add(ref);
        }
      }

      const vistas = new Set<string>();
      for (const ref of referenciasNuevas) {
        if (!/^(\d{4}|\d{6})$/.test(ref)) {
          throw new Error('Cada referencia debe tener 4 o 6 dígitos.');
        }
        if (vistas.has(ref)) {
          throw new Error(`La referencia ${ref} está repetida en el pago.`);
        }
        if (usadas.has(ref)) {
          throw new Error(`La referencia ${ref} ya está registrada en esta factura.`);
        }
        vistas.add(ref);
      }
    }

    const referenciaTexto =
      referenciasNuevas.length > 0
        ? referenciasNuevas.join(' · ')
        : data.referencia?.trim() || null;

    const { moneda, ubicacion } = resolverBolsillo(data.metodo);
    const montoBs = moneda === 'VES' ? redondear(data.montoUsd * tasaAbono, 4) : null;
    const esCompra = facturaActual.tipo === 'compra';

    if (esCompra) {
      const montoEnBolsillo = moneda === 'USD' ? data.montoUsd : (montoBs ?? 0);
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
        referencia: referenciaTexto,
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
      monto: moneda === 'USD' ? redondear(data.montoUsd, 4) : (montoBs ?? 0),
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

/**
 * Registra varios pagos de una misma factura en una sola transacción.
 *
 * Todos comparten la fecha y la tasa del lote. Cada pago conserva su método,
 * monto y referencia, y queda agrupado con `grupoPago` para poder auditarlo.
 */
export async function registrarAbonosLote(data: RegistrarAbonosLoteData) {
  if (data.pagos.length === 0) throw new Error('Agrega al menos un pago.');
  if (!data.grupoPago.trim()) throw new Error('El lote de pagos no tiene identificador.');

  const fechaActual = new Date().toISOString();
  const fechaMovimiento = data.fecha || fechaActual;
  if (Number.isNaN(new Date(fechaMovimiento).getTime())) {
    throw new Error('La fecha de los pagos no es válida.');
  }
  if (data.pagos.some((pago) => !Number.isFinite(pago.montoUsd) || pago.montoUsd <= 0)) {
    throw new Error('Cada pago debe tener un monto mayor a 0.');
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
    if (tasaAbono <= 0) throw new Error('La tasa de los pagos no es válida.');

    const abonado = await tx
      .select({ total: sql<number>`COALESCE(SUM(monto_usd), 0)` })
      .from(abono)
      .where(and(eq(abono.facturaId, data.facturaId), eq(abono.anulado, false)));

    const totalAbonado = Number(abonado[0]?.total) || 0;
    const totalFactura = Number(facturaActual.totalUsd) || 0;
    const saldo = facturaActual.estado === 'pagada' ? 0 : redondear(totalFactura - totalAbonado, 4);
    if (saldo <= 0.0001) throw new Error('La factura ya está pagada.');

    const totalLote = redondear(
      data.pagos.reduce((acc, pago) => acc + (Number(pago.montoUsd) || 0), 0),
      4
    );
    if (totalLote > saldo + 0.0001) {
      throw new Error(`Los pagos superan el saldo pendiente ($${saldo.toFixed(2)}).`);
    }

    const referencias = data.pagos
      .map((pago) => pago.referencia?.trim())
      .filter(Boolean) as string[];
    const unicas = new Set<string>();
    for (const referencia of referencias) {
      if (unicas.has(referencia)) {
        throw new Error(`La referencia ${referencia} está repetida en el lote.`);
      }
      unicas.add(referencia);
    }
    if (referencias.length > 0) {
      const existentes = await tx
        .select({ referencia: abono.referencia })
        .from(abono)
        .where(and(eq(abono.facturaId, data.facturaId), eq(abono.anulado, false)));

      const usadas = new Set<string>();
      for (const fila of existentes) {
        for (const ref of separarReferencias(fila.referencia)) usadas.add(ref);
      }
      const repetida = referencias.find((ref) => usadas.has(ref));
      if (repetida) {
        throw new Error(`La referencia ${repetida} ya está registrada.`);
      }
    }

    for (const pago of data.pagos) {
      if (
        (pago.metodo === 'banco' || pago.metodo === 'pago_movil') &&
        !/^(\d{4}|\d{6})$/.test(pago.referencia?.trim() ?? '')
      ) {
        throw new Error('Cada pago bancario necesita los últimos 4 o 6 dígitos de la referencia.');
      }
    }

    const esCompra = facturaActual.tipo === 'compra';

    if (esCompra) {
      const necesidades = new Map<string, number>();
      for (const pago of data.pagos) {
        const { moneda, ubicacion } = resolverBolsillo(pago.metodo);
        const montoEnBolsillo =
          moneda === 'USD' ? pago.montoUsd : redondear(pago.montoUsd * tasaAbono, 4);
        const clave = `${moneda}|${ubicacion}`;
        necesidades.set(clave, (necesidades.get(clave) ?? 0) + montoEnBolsillo);
      }

      for (const [clave, monto] of necesidades) {
        const [moneda, ubicacion] = clave.split('|') as [
          'USD' | 'VES',
          'efectivo' | 'banco' | 'divisas',
        ];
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
        if (saldoCaja + 0.01 < monto) {
          throw new Error(
            `Saldo insuficiente en ${ubicacion}. Disponible: ${saldoCaja.toFixed(2)} ${moneda}.`
          );
        }
      }
    }

    const nuevos: (typeof abono.$inferSelect)[] = [];
    let acumulado = totalAbonado;

    for (const pago of data.pagos) {
      const { moneda, ubicacion } = resolverBolsillo(pago.metodo);
      const montoUsd = redondear(pago.montoUsd, 4);
      const montoBs = moneda === 'VES' ? redondear(montoUsd * tasaAbono, 4) : null;

      const [nuevoAbono] = await tx
        .insert(abono)
        .values({
          facturaId: data.facturaId,
          fecha: fechaMovimiento,
          metodo: pago.metodo,
          moneda,
          ubicacionCaja: ubicacion,
          montoBs,
          montoUsd,
          tasaId: tasaActual.id,
          tasaBsUsd: tasaAbono,
          referencia: pago.referencia?.trim() || null,
          nota: pago.nota?.trim() || 'Pago en lote',
          grupoPago: data.grupoPago.trim(),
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
        monto: moneda === 'USD' ? montoUsd : (montoBs ?? 0),
        montoUsdEquivalente: montoUsd,
        tasaId: tasaActual.id,
        referenciaTipo: 'abono',
        referenciaId: nuevoAbono.id,
        nota: esCompra ? 'Pago a factura de compra' : 'Abono a factura de venta',
        creadoEn: fechaActual,
      });

      nuevos.push(nuevoAbono);
      acumulado += montoUsd;
    }

    if (acumulado >= totalFactura - 0.0001) {
      await tx.update(factura).set({ estado: 'pagada' }).where(eq(factura.id, data.facturaId));
    }

    return nuevos;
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
