import { and, asc, desc, eq, inArray, ne, sql, type SQL } from 'drizzle-orm';
import { db } from '../client';
import {
  abono,
  ajusteFactura,
  cajaMovimiento,
  estadoProducto,
  factura,
  facturaItem,
  loteConsumo,
  merma,
  persona,
  productoBase,
  tasaCambio,
} from '../schema';
import { esVencida } from '../../lib/format';
import { redondear } from '../../lib/numeros';
import { resolverFormaPago, type FormaPagoFactura } from '../../lib/pagos';
import { calcularRentabilidad } from '../../lib/rentabilidad';
import { generarNumeroFactura } from './facturaNumero';
import { expresionSaldoFactura } from './facturaSql';

export interface ItemVenta {
  productoBaseId: number;
  estadoId: number | null;
  cantidad: number;
  precioUnitarioUsd: number;
}

export interface OpcionesVenta {
  /** Fecha de emisión en ISO 8601. Por defecto, ahora. */
  fecha?: string;
  /** Fecha de vencimiento en ISO 8601. Solo aplica a facturas a crédito. */
  fechaVencimiento?: string | null;
  /** Tasa Bs/USD de esta venta. Si no se indica, se usa la tasa global. */
  tasaBsUsd?: number;
  /** Forma de pago de la factura. `credito` deja saldo pendiente. */
  formaPago?: FormaPagoFactura;
  /** Código o referencia de la operación cuando el pago es por transferencia. */
  referenciaPago?: string;
}

export interface FacturaVentaListado {
  id: number;
  numeroFactura: string | null;
  fecha: string;
  fechaVencimiento: string | null;
  total: number;
  saldo: number;
  /** Costo FIFO de lo vendido. */
  costo: number;
  /** Ganancia bruta: total − costo. */
  ganancia: number;
  estado: string;
  metodoPago: string | null;
  estadoVisual: 'pendiente' | 'pagada' | 'vencida' | 'anulada';
  cliente: string;
  personaId: number;
  tasaBsUsd: number | null;
}

/**
 * Registra una venta, calcula el costo FIFO real de cada línea y, si la forma
 * de pago no es crédito, registra el cobro completo en caja en la misma
 * transacción.
 *
 * El costo se obtiene consumiendo los lotes de compra más antiguos que aún
 * tengan existencia disponible. Si se vende más de lo registrado (venta con
 * aviso), la parte sin lote se valora con el último costo de compra conocido
 * para no falsear la ganancia con un costo cero.
 */
export async function registrarVenta(
  negocioId: number,
  clienteId: number,
  tasaId: number,
  items: ItemVenta[],
  opciones: OpcionesVenta = {}
) {
  if (items.length === 0) {
    throw new Error('Debes agregar al menos un producto a la factura.');
  }

  for (const item of items) {
    if (!Number.isFinite(item.cantidad) || item.cantidad <= 0) {
      throw new Error('La cantidad de cada producto debe ser mayor a 0.');
    }
    if (!Number.isFinite(item.precioUnitarioUsd) || item.precioUnitarioUsd < 0) {
      throw new Error('El precio de cada producto debe ser válido.');
    }
  }
  if (
    opciones.tasaBsUsd !== undefined &&
    (!Number.isFinite(opciones.tasaBsUsd) || opciones.tasaBsUsd <= 0)
  ) {
    throw new Error('La tasa de la venta debe ser un número mayor a 0.');
  }

  const fechaActual = new Date().toISOString();
  const fechaEmision = opciones.fecha ?? fechaActual;
  const formaPago: FormaPagoFactura = opciones.formaPago ?? 'credito';
  const pago = resolverFormaPago(formaPago);
  if (formaPago !== 'credito' && !pago) {
    throw new Error('La forma de pago seleccionada no es válida.');
  }

  const totalUsd = redondear(
    items.reduce((acc, item) => acc + item.cantidad * item.precioUnitarioUsd, 0),
    4
  );
  if (pago && totalUsd <= 0) {
    throw new Error('El total de la venta debe ser mayor a 0 para registrar el pago.');
  }

  return db.transaction(async (tx) => {
    const cliente = await tx
      .select({ id: persona.id })
      .from(persona)
      .where(eq(persona.id, clienteId))
      .limit(1);
    if (cliente.length === 0) throw new Error('El cliente seleccionado no existe.');

    const tasa = await tx
      .select({ id: tasaCambio.id, tasaBsUsd: tasaCambio.tasaBsUsd })
      .from(tasaCambio)
      .where(eq(tasaCambio.id, tasaId))
      .limit(1);
    if (tasa.length === 0) throw new Error('La tasa de cambio seleccionada no existe.');

    const tasaFactura = redondear(
      Number(opciones.tasaBsUsd) > 0 ? Number(opciones.tasaBsUsd) : Number(tasa[0].tasaBsUsd) || 0,
      4
    );
    if (tasaFactura <= 0) throw new Error('La tasa de la venta no es válida.');

    const numeroFactura = await generarNumeroFactura(tx, 'venta');

    const [nuevaFactura] = await tx
      .insert(factura)
      .values({
        negocioId,
        personaId: clienteId,
        tipo: 'venta',
        numeroFactura,
        fechaEmision,
        fechaVencimiento: formaPago === 'credito' ? (opciones.fechaVencimiento ?? null) : null,
        tasaId,
        tasaBsUsd: tasaFactura,
        totalUsd,
        estado: pago ? 'pagada' : 'pendiente',
        metodoPago: formaPago,
        creadoEn: fechaActual,
      })
      .returning();

    // Consumos y mermas acumulados solo de los productos de esta venta.
    // Filtrarlos evita recorrer todo el historial de lotes en cada factura.
    const productoIds = [...new Set(items.map((item) => item.productoBaseId))];
    const consumos = await tx
      .select({
        itemId: loteConsumo.facturaItemCompraId,
        total: sql<number>`SUM(${loteConsumo.cantidad})`,
      })
      .from(loteConsumo)
      .innerJoin(facturaItem, eq(loteConsumo.facturaItemCompraId, facturaItem.id))
      .where(inArray(facturaItem.productoBaseId, productoIds))
      .groupBy(loteConsumo.facturaItemCompraId);

    const mapaConsumos = new Map<number, number>(
      consumos.map((fila) => [fila.itemId, Number(fila.total) || 0])
    );

    const mermas = await tx
      .select({
        itemId: merma.facturaItemCompraId,
        total: sql<number>`SUM(${merma.cantidad})`,
      })
      .from(merma)
      .where(and(eq(merma.anulada, false), inArray(merma.productoBaseId, productoIds)))
      .groupBy(merma.facturaItemCompraId);

    const mapaMermas = new Map<number, number>(
      mermas
        .filter((fila) => fila.itemId !== null)
        .map((fila) => [fila.itemId as number, Number(fila.total) || 0])
    );

    for (const item of items) {
      const producto = await tx
        .select({ id: productoBase.id })
        .from(productoBase)
        .where(eq(productoBase.id, item.productoBaseId))
        .limit(1);
      if (producto.length === 0) {
        throw new Error('Uno de los productos seleccionados no existe.');
      }

      const [nuevoItem] = await tx
        .insert(facturaItem)
        .values({
          facturaId: nuevaFactura.id,
          productoBaseId: item.productoBaseId,
          estadoId: item.estadoId,
          cantidad: item.cantidad,
          precioUnitarioUsd: item.precioUnitarioUsd,
          costoUnitarioUsd: 0,
          subtotalUsd: redondear(item.cantidad * item.precioUnitarioUsd, 4),
          tasaId,
        })
        .returning();

      const lotes = await tx
        .select({
          id: facturaItem.id,
          cantidad: facturaItem.cantidad,
          costoUnitarioUsd: facturaItem.costoUnitarioUsd,
          fecha: factura.fechaEmision,
        })
        .from(facturaItem)
        .innerJoin(factura, eq(facturaItem.facturaId, factura.id))
        .where(
          and(
            eq(factura.tipo, 'compra'),
            ne(factura.estado, 'anulada'),
            eq(facturaItem.productoBaseId, item.productoBaseId)
          )
        )
        .orderBy(asc(factura.fechaEmision), asc(facturaItem.id));

      let restante = item.cantidad;
      let costoTotal = 0;
      const ultimoCosto =
        lotes.length > 0 ? Number(lotes[lotes.length - 1].costoUnitarioUsd) || 0 : 0;

      for (const lote of lotes) {
        if (restante <= 0) break;

        const consumido = mapaConsumos.get(lote.id) ?? 0;
        const mermado = mapaMermas.get(lote.id) ?? 0;
        const disponible = Math.max(0, (Number(lote.cantidad) || 0) - consumido - mermado);
        if (disponible <= 0) continue;

        const tomada = Math.min(restante, disponible);
        const costo = Number(lote.costoUnitarioUsd) || 0;
        costoTotal += tomada * costo;
        restante -= tomada;
        mapaConsumos.set(lote.id, consumido + tomada);

        await tx.insert(loteConsumo).values({
          facturaItemVentaId: nuevoItem.id,
          facturaItemCompraId: lote.id,
          cantidad: tomada,
          costoUnitarioUsd: costo,
        });
      }

      // Venta por encima del stock registrado: se valora al último costo conocido.
      if (restante > 0) {
        costoTotal += restante * ultimoCosto;
      }

      // Se guarda con 8 decimales para que cantidad × costo unitario reconstruya
      // el costo FIFO total sin deriva apreciable en cantidades grandes.
      const costoPromedio = item.cantidad > 0 ? costoTotal / item.cantidad : 0;
      await tx
        .update(facturaItem)
        .set({ costoUnitarioUsd: redondear(costoPromedio, 8) })
        .where(eq(facturaItem.id, nuevoItem.id));
    }

    // Cobro inmediato: se registra el abono y el ingreso en caja en la misma
    // transacción para que la factura pagada siempre tenga su movimiento.
    if (pago) {
      const montoBs = pago.moneda === 'VES' ? redondear(totalUsd * tasaFactura, 4) : null;
      const [nuevoAbono] = await tx
        .insert(abono)
        .values({
          facturaId: nuevaFactura.id,
          fecha: fechaEmision,
          metodo: pago.metodo,
          moneda: pago.moneda,
          ubicacionCaja: pago.ubicacion,
          montoBs,
          montoUsd: totalUsd,
          tasaId,
          tasaBsUsd: tasaFactura,
          referencia: opciones.referenciaPago?.trim() || null,
          nota: 'Pago al contado',
          creadoEn: fechaActual,
        })
        .returning();

      await tx.insert(cajaMovimiento).values({
        negocioId,
        fecha: fechaEmision,
        moneda: pago.moneda,
        ubicacion: pago.ubicacion,
        tipo: 'ingreso',
        monto: pago.moneda === 'VES' ? (montoBs ?? 0) : totalUsd,
        tasaId,
        montoUsdEquivalente: totalUsd,
        referenciaTipo: 'abono',
        referenciaId: nuevoAbono.id,
        nota: 'Pago de venta al contado',
        creadoEn: fechaActual,
      });
    }

    return nuevaFactura;
  });
}

/** Facturas de venta del negocio con saldo pendiente y estado visual. */
export async function obtenerFacturasVenta(
  negocioId: number,
  rango?: { desde: string | null; hasta: string | null }
): Promise<FacturaVentaListado[]> {
  const condiciones: SQL[] = [
    eq(factura.negocioId, negocioId),
    eq(factura.tipo, 'venta'),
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
      costo: sql<number>`COALESCE((
        SELECT SUM(fi.cantidad * fi.costo_unitario_usd)
        FROM factura_item fi
        WHERE fi.factura_id = factura.id
      ), 0)`,
      estado: factura.estado,
      metodoPago: factura.metodoPago,
      cliente: persona.nombre,
      personaId: persona.id,
      tasaBsUsd: factura.tasaBsUsd,
    })
    .from(factura)
    .innerJoin(persona, eq(factura.personaId, persona.id))
    .where(and(...condiciones))
    .orderBy(desc(factura.fechaEmision), desc(factura.id));

  return filas.map((fila) => {
    const saldo = redondear(Number(fila.saldo) || 0, 4);
    const total = Number(fila.total) || 0;
    const { costoUsd, gananciaUsd } = calcularRentabilidad(total, Number(fila.costo) || 0);
    let estadoVisual: FacturaVentaListado['estadoVisual'] = 'pendiente';
    if (fila.estado === 'anulada') estadoVisual = 'anulada';
    else if (fila.estado === 'pagada' || saldo <= 0.0001) estadoVisual = 'pagada';
    else if (esVencida(fila.fechaVencimiento)) estadoVisual = 'vencida';

    return {
      ...fila,
      total,
      saldo,
      costo: costoUsd,
      ganancia: gananciaUsd,
      estadoVisual,
      tasaBsUsd:
        fila.tasaBsUsd === null || fila.tasaBsUsd === undefined
          ? null
          : Number(fila.tasaBsUsd) || 0,
    };
  });
}

/** Detalle de productos vendidos en un rango, para reportes internos. */
export interface ItemVentaReporte {
  facturaId: number;
  numeroFactura: string | null;
  cliente: string;
  fecha: string;
  producto: string;
  estado: string | null;
  cantidad: number;
  unidad: string;
  precioUnitarioUsd: number;
  costoUnitarioUsd: number;
  subtotalUsd: number;
}

/** Líneas de facturas de venta no anuladas, filtradas por fecha. */
export async function obtenerItemsVentaReporte(
  negocioId: number,
  rango?: { desde: string | null; hasta: string | null }
): Promise<ItemVentaReporte[]> {
  const condiciones: SQL[] = [
    eq(factura.negocioId, negocioId),
    eq(factura.tipo, 'venta'),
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
      facturaId: factura.id,
      numeroFactura: factura.numeroFactura,
      cliente: persona.nombre,
      fecha: factura.fechaEmision,
      producto: productoBase.nombre,
      estado: estadoProducto.nombre,
      cantidad: facturaItem.cantidad,
      unidad: productoBase.unidadDefault,
      precioUnitarioUsd: facturaItem.precioUnitarioUsd,
      costoUnitarioUsd: facturaItem.costoUnitarioUsd,
      subtotalUsd: facturaItem.subtotalUsd,
    })
    .from(facturaItem)
    .innerJoin(factura, eq(facturaItem.facturaId, factura.id))
    .innerJoin(persona, eq(factura.personaId, persona.id))
    .innerJoin(productoBase, eq(facturaItem.productoBaseId, productoBase.id))
    .leftJoin(estadoProducto, eq(facturaItem.estadoId, estadoProducto.id))
    .where(and(...condiciones))
    .orderBy(asc(factura.fechaEmision), asc(facturaItem.id));

  return filas.map((fila) => ({
    ...fila,
    cantidad: Number(fila.cantidad) || 0,
    precioUnitarioUsd: Number(fila.precioUnitarioUsd) || 0,
    costoUnitarioUsd: Number(fila.costoUnitarioUsd) || 0,
    subtotalUsd: Number(fila.subtotalUsd) || 0,
    unidad: fila.unidad ?? 'unidad',
  }));
}

/** Detalle completo de una factura: cabecera, persona, líneas y abonos. */
export async function obtenerDetalleFactura(facturaId: number) {
  const cabeceras = await db
    .select({
      factura,
      persona,
      tasa: tasaCambio,
    })
    .from(factura)
    .innerJoin(persona, eq(factura.personaId, persona.id))
    .leftJoin(tasaCambio, eq(factura.tasaId, tasaCambio.id))
    .where(eq(factura.id, facturaId))
    .limit(1);

  if (cabeceras.length === 0) return null;

  const items = await db
    .select({
      id: facturaItem.id,
      producto: productoBase.nombre,
      unidad: productoBase.unidadDefault,
      estado: estadoProducto.nombre,
      cantidad: facturaItem.cantidad,
      precioUnitarioUsd: facturaItem.precioUnitarioUsd,
      costoUnitarioUsd: facturaItem.costoUnitarioUsd,
      subtotalUsd: facturaItem.subtotalUsd,
    })
    .from(facturaItem)
    .innerJoin(productoBase, eq(facturaItem.productoBaseId, productoBase.id))
    .leftJoin(estadoProducto, eq(facturaItem.estadoId, estadoProducto.id))
    .where(eq(facturaItem.facturaId, facturaId))
    .orderBy(asc(facturaItem.id));

  const abonos = await db
    .select({
      id: abono.id,
      facturaId: abono.facturaId,
      fecha: abono.fecha,
      metodo: abono.metodo,
      moneda: abono.moneda,
      ubicacionCaja: abono.ubicacionCaja,
      montoBs: abono.montoBs,
      montoUsd: abono.montoUsd,
      tasaId: abono.tasaId,
      tasaBsUsd: abono.tasaBsUsd,
      tasaGlobalBsUsd: tasaCambio.tasaBsUsd,
      referencia: abono.referencia,
      nota: abono.nota,
      grupoPago: abono.grupoPago,
      anulado: abono.anulado,
      creadoEn: abono.creadoEn,
    })
    .from(abono)
    .leftJoin(tasaCambio, eq(abono.tasaId, tasaCambio.id))
    .where(and(eq(abono.facturaId, facturaId), eq(abono.anulado, false)))
    .orderBy(desc(abono.fecha), desc(abono.id));

  const totalAbonado = abonos.reduce((acc, fila) => acc + (Number(fila.montoUsd) || 0), 0);
  const ajustes = await db
    .select({
      id: ajusteFactura.id,
      montoUsd: ajusteFactura.montoUsd,
      motivo: ajusteFactura.motivo,
      fecha: ajusteFactura.fecha,
      creadoEn: ajusteFactura.creadoEn,
    })
    .from(ajusteFactura)
    .where(eq(ajusteFactura.facturaId, facturaId))
    .orderBy(desc(ajusteFactura.fecha), desc(ajusteFactura.id));
  const totalFactura = Number(cabeceras[0].factura.totalUsd) || 0;
  const costoVendidoUsd = redondear(
    items.reduce(
      (acc, item) => acc + (Number(item.cantidad) || 0) * (Number(item.costoUnitarioUsd) || 0),
      0
    ),
    4
  );
  const { gananciaUsd, margenPct } = calcularRentabilidad(totalFactura, costoVendidoUsd);
  const saldoUsd =
    cabeceras[0].factura.estado === 'pagada' || cabeceras[0].factura.estado === 'anulada'
      ? 0
      : redondear(totalFactura - totalAbonado, 4);

  let estadoVisual: 'pendiente' | 'pagada' | 'vencida' | 'anulada' = 'pendiente';
  if (cabeceras[0].factura.estado === 'anulada') estadoVisual = 'anulada';
  else if (cabeceras[0].factura.estado === 'pagada' || saldoUsd <= 0.0001) estadoVisual = 'pagada';
  else if (esVencida(cabeceras[0].factura.fechaVencimiento)) estadoVisual = 'vencida';

  return {
    factura: cabeceras[0].factura,
    persona: cabeceras[0].persona,
    tasa: cabeceras[0].tasa,
    items,
    abonos,
    ajustes,
    totalAbonado: redondear(totalAbonado, 4),
    saldoUsd,
    estadoVisual,
    costoVendidoUsd,
    gananciaBrutaUsd: gananciaUsd,
    margenPct,
  };
}
