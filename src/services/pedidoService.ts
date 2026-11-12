import {
  cambiarEstadoPedido,
  crearPedido,
  listarPedidos,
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

/** Marca un pedido como realizado (`entregado`) o descartado (`cancelado`). */
export async function actualizarEstadoPedido(
  negocioId: number,
  pedidoId: number,
  estado: EstadoPedido
) {
  return cambiarEstadoPedido(negocioId, pedidoId, estado);
}
