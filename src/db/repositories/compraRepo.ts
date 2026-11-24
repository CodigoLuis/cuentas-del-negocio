import { and, desc, eq, sql, type SQL } from 'drizzle-orm';
import { db } from '../client';
import {
  abono,
  cajaMovimiento,
  factura,
  facturaItem,
  persona,
  productoBase,
  tasaCambio,
} from '../schema';
import { esVencida } from '../../lib/format';
import { redondear } from '../../lib/numeros';
import { generarNumeroFactura } from './facturaNumero';
import { expresionSaldoFactura } from './facturaSql';

export interface ItemCompra {
  productoBaseId: number;
  estadoId: number | null;
  cantidad: number;
  costoUnitarioUsd: number;
}

export interface RegistrarCompraData {
  negocioId: number;
  proveedorId: number;
  tasaId: number;
  items: ItemCompra[];
  contado: boolean;
  ubicacionCaja?: 'efectivo' | 'banco' | 'divisas';
  nota?: string | null;
  fecha?: string;
  /** Fecha de vencimiento en ISO 8601. Solo aplica a compras fiadas. */
  fechaVencimiento?: string | null;
  /** Tasa Bs/USD de esta compra. Si no se indica, se usa la tasa global. */
  tasaBsUsd?: number;
  /** Pago inicial opcional para compras fiadas. */
  pagoInicial?: {
    montoUsd: number;
    ubicacionCaja: 'efectivo' | 'banco' | 'divisas';
  };
}

export interface CompraListado {
  id: number;
  numeroFactura: string | null;
  fecha: string;
  fechaVencimiento: string | null;
  total: number;
  saldo: number;
  estado: string;
  metodoPago: string | null;
  estadoVisual: 'pendiente' | 'pagada' | 'vencida' | 'anulada';
  proveedor: string;
  personaId: number;
  tasaBsUsd: number | null;
}

/** Registra una compra de mercancía y, si es de contado, descuenta la caja. */
export async function registrarCompra(data: RegistrarCompraData) {
  if (data.items.length === 0) {
    throw new Error('Debes agregar al menos un producto a la compra.');
  }

  for (const item of data.items) {
    if (!Number.isFinite(item.cantidad) || item.cantidad <= 0) {
      throw new Error('La cantidad de cada producto debe ser mayor a 0.');
    }
    if (!Number.isFinite(item.costoUnitarioUsd) || item.costoUnitarioUsd < 0) {
      throw new Error('El costo de cada producto debe ser válido.');
    }
  }

  if (data.contado && !data.ubicacionCaja) {
    throw new Error('Debes indicar de qué bolsillo salió el dinero.');
  }
  if (data.tasaBsUsd !== undefined && (!Number.isFinite(data.tasaBsUsd) || data.tasaBsUsd <= 0)) {
    throw new Error('La tasa de la compra debe ser un número mayor a 0.');
  }

  const fechaActual = data.fecha || new Date().toISOString();
  const totalUsd = redondear(
    data.items.reduce((acc, item) => acc + item.cantidad * item.costoUnitarioUsd, 0),
    4
  );
  if (data.contado && totalUsd <= 0) {
    throw new Error('El total de la compra debe ser mayor a 0 para registrar el pago.');
  }
  if (data.contado && data.pagoInicial) {
    throw new Error('El pago inicial solo aplica a compras fiadas.');
  }
  if (data.pagoInicial) {
    if (!Number.isFinite(data.pagoInicial.montoUsd) || data.pagoInicial.montoUsd <= 0) {
      throw new Error('El pago inicial debe ser mayor a 0.');
    }
    if (data.pagoInicial.montoUsd > totalUsd + 0.0001) {
      throw new Error('El pago inicial no puede superar el total de la compra.');
    }
  }

  const pagoInicialUsd = data.pagoInicial?.montoUsd ?? 0;

  const metodoPago = data.contado
    ? data.ubicacionCaja === 'divisas'
      ? 'efectivo_usd'
      : data.ubicacionCaja === 'banco'
        ? 'transferencia'
        : 'efectivo_bs'
    : 'credito';

  return db.transaction(async (tx) => {
    const proveedor = await tx
      .select({ id: persona.id, nombre: persona.nombre })
      .from(persona)
      .where(and(eq(persona.id, data.proveedorId), eq(persona.esProveedor, true)))
      .limit(1);
    if (proveedor.length === 0) {
      throw new Error('El proveedor seleccionado no existe o no está marcado como proveedor.');
    }

    const tasas = await tx.select().from(tasaCambio).where(eq(tasaCambio.id, data.tasaId)).limit(1);
    const tasa = tasas[0];
    if (!tasa) throw new Error('La tasa de cambio seleccionada no existe.');

    const tasaFactura = redondear(
      Number(data.tasaBsUsd) > 0 ? Number(data.tasaBsUsd) : Number(tasa.tasaBsUsd) || 0,
      4
    );
    if (tasaFactura <= 0) throw new Error('La tasa de la compra no es válida.');

    for (const item of data.items) {
      const producto = await tx
        .select({ id: productoBase.id })
        .from(productoBase)
        .where(eq(productoBase.id, item.productoBaseId))
        .limit(1);
      if (producto.length === 0) {
        throw new Error('Uno de los productos seleccionados no existe.');
      }
    }

    // Validar la caja antes de insertar la factura: si no hay saldo, la
    // transacción se cancela sin dejar una compra a medias.
    const ubicacionCaja = data.contado ? data.ubicacionCaja : data.pagoInicial?.ubicacionCaja;
    const esDivisas = ubicacionCaja === 'divisas';
    const monedaCaja = esDivisas ? 'USD' : 'VES';
    const montoCaja = data.contado
      ? esDivisas
        ? totalUsd
        : redondear(totalUsd * tasaFactura, 4)
      : data.pagoInicial
        ? esDivisas
          ? data.pagoInicial.montoUsd
          : redondear(data.pagoInicial.montoUsd * tasaFactura, 4)
        : 0;

    if (ubicacionCaja && montoCaja > 0) {
      const saldos = await tx
        .select({
          total: sql<number>`COALESCE(SUM(CASE WHEN tipo IN ('ingreso', 'conversion_entrada') THEN monto ELSE -monto END), 0)`,
        })
        .from(cajaMovimiento)
        .where(
          and(
            eq(cajaMovimiento.negocioId, data.negocioId),
            eq(cajaMovimiento.moneda, monedaCaja),
            eq(cajaMovimiento.ubicacion, ubicacionCaja)
          )
        );

      const saldo = Number(saldos[0]?.total) || 0;
      if (saldo + 0.01 < montoCaja) {
        throw new Error(
          `Saldo insuficiente en ${ubicacionCaja}. Disponible: ${saldo.toFixed(2)} ${monedaCaja}.`
        );
      }
    }

    const numeroFactura = await generarNumeroFactura(tx, 'compra');

    const [nuevaFactura] = await tx
      .insert(factura)
      .values({
        negocioId: data.negocioId,
        personaId: data.proveedorId,
        tipo: 'compra',
        numeroFactura,
        fechaEmision: fechaActual,
        fechaVencimiento: data.contado ? null : (data.fechaVencimiento ?? null),
        tasaId: data.tasaId,
        tasaBsUsd: tasaFactura,
        totalUsd,
        estado: data.contado || pagoInicialUsd >= totalUsd - 0.0001 ? 'pagada' : 'pendiente',
        metodoPago,
        nota: data.nota?.trim() || null,
        creadoEn: new Date().toISOString(),
      })
      .returning();

    await tx.insert(facturaItem).values(
      data.items.map((item) => ({
        facturaId: nuevaFactura.id,
        productoBaseId: item.productoBaseId,
        estadoId: item.estadoId,
        cantidad: item.cantidad,
        precioUnitarioUsd: item.costoUnitarioUsd,
        costoUnitarioUsd: item.costoUnitarioUsd,
        subtotalUsd: redondear(item.cantidad * item.costoUnitarioUsd, 4),
        tasaId: data.tasaId,
      }))
    );

    if (data.contado && ubicacionCaja) {
      await tx.insert(cajaMovimiento).values({
        negocioId: data.negocioId,
        fecha: fechaActual,
        moneda: monedaCaja,
        ubicacion: ubicacionCaja,
        tipo: 'egreso',
        monto: montoCaja,
        montoUsdEquivalente: totalUsd,
        tasaId: data.tasaId,
        referenciaTipo: 'compra',
        referenciaId: nuevaFactura.id,
        nota: 'Compra de mercancía',
        creadoEn: new Date().toISOString(),
      });
    }

    if (data.pagoInicial) {
      const metodoInicial =
        data.pagoInicial.ubicacionCaja === 'divisas'
          ? 'divisas'
          : data.pagoInicial.ubicacionCaja === 'banco'
            ? 'banco'
            : 'efectivo';

      const [abonoInicial] = await tx
        .insert(abono)
        .values({
          facturaId: nuevaFactura.id,
          fecha: fechaActual,
          metodo: metodoInicial,
          moneda: monedaCaja,
          ubicacionCaja: data.pagoInicial.ubicacionCaja,
          montoBs: esDivisas ? null : redondear(data.pagoInicial.montoUsd * tasaFactura, 4),
          montoUsd: data.pagoInicial.montoUsd,
          tasaId: data.tasaId,
          tasaBsUsd: tasaFactura,
          nota: 'Pago inicial',
          creadoEn: new Date().toISOString(),
        })
        .returning();

      await tx.insert(cajaMovimiento).values({
        negocioId: data.negocioId,
        fecha: fechaActual,
        moneda: monedaCaja,
        ubicacion: data.pagoInicial.ubicacionCaja,
        tipo: 'egreso',
        monto: montoCaja,
        montoUsdEquivalente: data.pagoInicial.montoUsd,
        tasaId: data.tasaId,
        referenciaTipo: 'abono',
        referenciaId: abonoInicial.id,
        nota: 'Pago inicial de compra',
        creadoEn: new Date().toISOString(),
      });
    }

    return nuevaFactura;
  });
}

/** Historial de compras con saldo y estado visual. */
export async function listarCompras(
  negocioId: number,
  rango?: { desde: string | null; hasta: string | null }
): Promise<CompraListado[]> {
  const condiciones: SQL[] = [
    eq(factura.negocioId, negocioId),
    eq(factura.tipo, 'compra'),
    sql`factura.estado <> 'anulada'`,
  ];
  if (rango?.desde) {
    condiciones.push(sql`date(${factura.fechaEmision}, 'localtime') >= ${rango.desde}`);
  }
  if (rango?.hasta) {
    condiciones.push(sql`date(${factura.fechaEmision}, 'localtime') <= ${rango.hasta}`);
  }

  const filas = await db
    .select({
      id: factura.id,
      numeroFactura: factura.numeroFactura,
      fecha: factura.fechaEmision,
      fechaVencimiento: factura.fechaVencimiento,
      total: factura.totalUsd,
      saldo: expresionSaldoFactura(),
      estado: factura.estado,
      metodoPago: factura.metodoPago,
      proveedor: persona.nombre,
      personaId: persona.id,
      tasaBsUsd: factura.tasaBsUsd,
    })
    .from(factura)
    .innerJoin(persona, eq(factura.personaId, persona.id))
    .where(and(...condiciones))
    .orderBy(desc(factura.fechaEmision), desc(factura.id));

  return filas.map((fila) => {
    const saldo = redondear(Number(fila.saldo) || 0, 4);
    let estadoVisual: CompraListado['estadoVisual'] = 'pendiente';
    if (fila.estado === 'anulada') estadoVisual = 'anulada';
    else if (fila.estado === 'pagada' || saldo <= 0.0001) estadoVisual = 'pagada';
    else if (esVencida(fila.fechaVencimiento)) estadoVisual = 'vencida';

    return {
      ...fila,
      total: Number(fila.total) || 0,
      saldo,
      estadoVisual,
      tasaBsUsd:
        fila.tasaBsUsd === null || fila.tasaBsUsd === undefined
          ? null
          : Number(fila.tasaBsUsd) || 0,
    };
  });
}
