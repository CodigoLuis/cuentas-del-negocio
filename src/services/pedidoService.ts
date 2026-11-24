import {
  cambiarEstadoPedido,
  crearPedido,
  listarPedidos,
  marcarPedidoFacturado,
  actualizarPreciosPedido,
  obtenerPedidoPorId,
  type CrearPedidoData,
  type EstadoPedido,
} from '../db/repositories/pedidoRepo';

/** Registra un pedido u encargo. No afecta ventas, compras, stock ni caja. */
export async function registrarPedido(data: CrearPedidoData) {
  return crearPedido(data);
}

/** Pedidos del negocio, del más reciente al más antiguo. */
export async function pedidosDelNegocio(negocioId: number) {
  return listarPedidos(negocioId);
}

/** Pedido con sus líneas, para prellenar una venta. */
export async function pedidoPorId(pedidoId: number) {
  return obtenerPedidoPorId(pedidoId);
}

/** Enlaza el pedido con la factura y lo marca como entregado. */
export async function marcarPedidoFactura(pedidoId: number, facturaId: number) {
  return marcarPedidoFacturado(pedidoId, facturaId);
}

/** Guarda los precios por producto antes de abrir la venta. */
export async function guardarPreciosPedido(
  pedidoId: number,
  precios: { itemId: number; precioUsd: number; cantidadEntregada?: number | null }[]
) {
  return actualizarPreciosPedido(pedidoId, precios);
}

/** Marca un pedido como realizado (`entregado`) o descartado (`cancelado`). */
export async function actualizarEstadoPedido(
  negocioId: number,
  pedidoId: number,
  estado: EstadoPedido
) {
  return cambiarEstadoPedido(negocioId, pedidoId, estado);
}
