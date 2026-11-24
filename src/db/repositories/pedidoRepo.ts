import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { db } from '../client';
import { estadoProducto, pedido, pedidoItem, persona, productoBase } from '../schema';
import { redondear } from '../../lib/numeros';
import { obtenerPreciosCompraPorProducto } from './productoRepo';

export type EstadoPedido = 'pendiente' | 'entregado' | 'cancelado';

export interface PedidoItemInput {
  productoBaseId: number;
  estadoId?: number | null;
  cantidad: number;
  precioEstimadoUsd?: number | null;
  nota?: string | null;
}

export interface CrearPedidoData {
  negocioId: number;
  personaId: number;
  fechaPedido: string;
  fechaEntregaEstimada?: string | null;
  nota?: string | null;
  items: PedidoItemInput[];
}

export interface PedidoItemListado {
  id: number;
  productoBaseId: number;
  producto: string;
  unidad: string;
  estadoId: number | null;
  estado: string | null;
  cantidad: number;
  cantidadEntregada: number | null;
  precioEstimadoUsd: number;
  nota: string | null;
  /** Precios de compra con existencia, del más nuevo al más antiguo. */
  preciosCompraUsd?: number[];
}

export interface PedidoListado {
  id: number;
  personaId: number;
  persona: string;
  telefono: string | null;
  fechaPedido: string;
  fechaEntregaEstimada: string | null;
  estado: EstadoPedido;
  facturaId: number | null;
  nota: string | null;
  items: PedidoItemListado[];
  cantidadItems: number;
  totalEstimadoUsd: number;
}

const ESTADOS_VALIDOS: EstadoPedido[] = ['pendiente', 'entregado', 'cancelado'];

/** Crea un pedido con sus líneas en una sola transacción. */
export async function crearPedido(data: CrearPedidoData): Promise<number> {
  if (!Number.isFinite(data.personaId) || data.personaId <= 0) {
    throw new Error('Selecciona el cliente del pedido.');
  }
  if (!data.fechaPedido || Number.isNaN(new Date(data.fechaPedido).getTime())) {
    throw new Error('La fecha del pedido no es válida.');
  }
  if (!data.items || data.items.length === 0) {
    throw new Error('Agrega al menos un producto al pedido.');
  }

  const items = data.items.map((item, indice) => {
    const cantidad = Number(item.cantidad);
    if (!Number.isFinite(cantidad) || cantidad <= 0) {
      throw new Error(`La cantidad del producto ${indice + 1} debe ser mayor a 0.`);
    }
    if (!Number.isFinite(item.productoBaseId) || item.productoBaseId <= 0) {
      throw new Error(`Selecciona el producto ${indice + 1} del pedido.`);
    }

    const precio = Number(item.precioEstimadoUsd);
    return {
      productoBaseId: item.productoBaseId,
      estadoId: item.estadoId ?? null,
      cantidad: redondear(cantidad, 4),
      precioEstimadoUsd: Number.isFinite(precio) && precio >= 0 ? redondear(precio, 4) : null,
      nota: item.nota?.trim() || null,
    };
  });

  return db.transaction(async (tx) => {
    const [nuevo] = await tx
      .insert(pedido)
      .values({
        negocioId: data.negocioId,
        personaId: data.personaId,
        fechaPedido: data.fechaPedido,
        fechaEntregaEstimada: data.fechaEntregaEstimada || null,
        estado: 'pendiente',
        nota: data.nota?.trim() || null,
        creadoEn: new Date().toISOString(),
      })
      .returning({ id: pedido.id });

    await tx.insert(pedidoItem).values(
      items.map((item) => ({
        pedidoId: nuevo.id,
        productoBaseId: item.productoBaseId,
        estadoId: item.estadoId,
        cantidad: item.cantidad,
        precioEstimadoUsd: item.precioEstimadoUsd,
        nota: item.nota,
      }))
    );

    return nuevo.id;
  });
}

/** Lista los pedidos del negocio con sus líneas agrupadas. */
export async function listarPedidos(negocioId: number): Promise<PedidoListado[]> {
  const filasPedido = await db
    .select({
      id: pedido.id,
      personaId: pedido.personaId,
      persona: persona.nombre,
      telefono: persona.telefono,
      fechaPedido: pedido.fechaPedido,
      fechaEntregaEstimada: pedido.fechaEntregaEstimada,
      estado: pedido.estado,
      facturaId: pedido.facturaId,
      nota: pedido.nota,
    })
    .from(pedido)
    .innerJoin(persona, eq(pedido.personaId, persona.id))
    .where(eq(pedido.negocioId, negocioId))
    .orderBy(desc(pedido.fechaPedido), desc(pedido.id));

  if (filasPedido.length === 0) return [];

  const ids = filasPedido.map((fila) => fila.id);
  const filasItems = await db
    .select({
      id: pedidoItem.id,
      pedidoId: pedidoItem.pedidoId,
      productoBaseId: pedidoItem.productoBaseId,
      producto: productoBase.nombre,
      unidad: productoBase.unidadDefault,
      estadoId: pedidoItem.estadoId,
      estado: estadoProducto.nombre,
      cantidad: pedidoItem.cantidad,
      cantidadEntregada: pedidoItem.cantidadEntregada,
      precioEstimadoUsd: pedidoItem.precioEstimadoUsd,
      nota: pedidoItem.nota,
    })
    .from(pedidoItem)
    .innerJoin(productoBase, eq(pedidoItem.productoBaseId, productoBase.id))
    .leftJoin(estadoProducto, eq(pedidoItem.estadoId, estadoProducto.id))
    .where(inArray(pedidoItem.pedidoId, ids))
    .orderBy(asc(pedidoItem.id));

  const preciosPorProducto = await obtenerPreciosCompraPorProducto(
    2,
    [...new Set(filasItems.map((fila) => fila.productoBaseId))]
  );

  const itemsPorPedido = new Map<number, PedidoItemListado[]>();
  for (const fila of filasItems) {
    const lista = itemsPorPedido.get(fila.pedidoId) ?? [];
    lista.push({
      id: fila.id,
      productoBaseId: fila.productoBaseId,
      producto: fila.producto,
      unidad: fila.unidad ?? 'unidad',
      estadoId: fila.estadoId ?? null,
      estado: fila.estado ?? null,
      cantidad: Number(fila.cantidad) || 0,
      cantidadEntregada:
        fila.cantidadEntregada === null || fila.cantidadEntregada === undefined
          ? null
          : Number(fila.cantidadEntregada) || 0,
      precioEstimadoUsd: Number(fila.precioEstimadoUsd) || 0,
      nota: fila.nota,
      preciosCompraUsd: preciosPorProducto.get(fila.productoBaseId) ?? [],
    });
    itemsPorPedido.set(fila.pedidoId, lista);
  }

  return filasPedido.map((fila) => {
    const items = itemsPorPedido.get(fila.id) ?? [];
    return {
      id: fila.id,
      personaId: fila.personaId,
      persona: fila.persona,
      telefono: fila.telefono,
      fechaPedido: fila.fechaPedido,
      fechaEntregaEstimada: fila.fechaEntregaEstimada,
      estado: (ESTADOS_VALIDOS.includes(fila.estado as EstadoPedido)
        ? fila.estado
        : 'pendiente') as EstadoPedido,
      facturaId: fila.facturaId ?? null,
      nota: fila.nota,
      items,
      cantidadItems: items.length,
      totalEstimadoUsd: redondear(
        items.reduce((total, item) => total + item.cantidad * item.precioEstimadoUsd, 0),
        4
      ),
    };
  });
}

/** Cambia el estado de un pedido: pendiente, entregado (realizado) o cancelado. */
export async function cambiarEstadoPedido(
  negocioId: number,
  pedidoId: number,
  estado: EstadoPedido
): Promise<void> {
  if (!ESTADOS_VALIDOS.includes(estado)) {
    throw new Error('El estado del pedido no es válido.');
  }

  const actualizados = await db
    .update(pedido)
    .set({ estado })
    .where(and(eq(pedido.id, pedidoId), eq(pedido.negocioId, negocioId)))
    .returning({ id: pedido.id });

  if (actualizados.length === 0) {
    throw new Error('El pedido ya no existe.');
  }
}

/** Devuelve un pedido con sus líneas, o `null` si no existe. */
export async function obtenerPedidoPorId(pedidoId: number): Promise<PedidoListado | null> {
  const filas = await db
    .select({ negocioId: pedido.negocioId })
    .from(pedido)
    .where(eq(pedido.id, pedidoId))
    .limit(1);
  if (!filas[0]) return null;

  const lista = await listarPedidos(filas[0].negocioId);
  return lista.find((item) => item.id === pedidoId) ?? null;
}

/** Marca el pedido como entregado y lo enlaza con la factura generada. */
export async function marcarPedidoFacturado(pedidoId: number, facturaId: number): Promise<void> {
  const actualizados = await db
    .update(pedido)
    .set({ estado: 'entregado', facturaId })
    .where(eq(pedido.id, pedidoId))
    .returning({ id: pedido.id });

  if (actualizados.length === 0) {
    throw new Error('El pedido ya no existe.');
  }
}

/** Guarda los precios y cantidades entregadas antes de facturar el pedido. */
export async function actualizarPreciosPedido(
  pedidoId: number,
  precios: { itemId: number; precioUsd: number; cantidadEntregada?: number | null }[]
): Promise<void> {
  if (precios.length === 0) {
    throw new Error('El pedido no tiene productos para facturar.');
  }

  await db.transaction(async (tx) => {
    for (const precio of precios) {
      if (!Number.isFinite(precio.precioUsd) || precio.precioUsd <= 0) {
        throw new Error('Cada producto necesita un precio mayor a 0.');
      }
      if (
        precio.cantidadEntregada !== undefined &&
        precio.cantidadEntregada !== null &&
        (!Number.isFinite(precio.cantidadEntregada) || precio.cantidadEntregada <= 0)
      ) {
        throw new Error('Cada cantidad entregada debe ser mayor a 0.');
      }

      const actualizados = await tx
        .update(pedidoItem)
        .set({
          precioEstimadoUsd: redondear(precio.precioUsd, 4),
          ...(precio.cantidadEntregada !== undefined
            ? {
                cantidadEntregada:
                  precio.cantidadEntregada === null ? null : redondear(precio.cantidadEntregada, 4),
              }
            : {}),
        })
        .where(and(eq(pedidoItem.id, precio.itemId), eq(pedidoItem.pedidoId, pedidoId)))
        .returning({ id: pedidoItem.id });

      if (actualizados.length === 0) {
        throw new Error('Uno de los productos del pedido ya no existe.');
      }
    }
  });
}
