import {
  registrarVenta,
  obtenerFacturasVenta,
  type ItemVenta,
  type OpcionesVenta,
} from '../db/repositories/ventaRepo';
import { validarVencimientoIso } from '../lib/format';

export type { ItemVenta, OpcionesVenta };

/** Crea una factura de venta con costo FIFO y forma de pago opcional. */
export async function crearFacturaVenta(
  negocioId: number,
  clienteId: number,
  tasaId: number,
  items: ItemVenta[],
  opciones: OpcionesVenta = {}
) {
  if (!negocioId || !clienteId || !tasaId) {
    throw new Error('Faltan datos del negocio, el cliente o la tasa.');
  }
  if (items.length === 0) {
    throw new Error('Debes agregar al menos un producto a la factura.');
  }
  if (opciones.fecha && Number.isNaN(new Date(opciones.fecha).getTime())) {
    throw new Error('La fecha de la venta no es válida.');
  }
  if (
    opciones.tasaBsUsd !== undefined &&
    (!Number.isFinite(opciones.tasaBsUsd) || opciones.tasaBsUsd <= 0)
  ) {
    throw new Error('La tasa de la venta debe ser un número mayor a 0.');
  }
  if (opciones.formaPago === 'transferencia' && !opciones.referenciaPago?.trim()) {
    throw new Error('Escribe el código o referencia de la operación de la transferencia.');
  }
  const errorVencimiento = validarVencimientoIso(
    opciones.fechaVencimiento,
    opciones.fecha ?? new Date().toISOString()
  );
  if (errorVencimiento) throw new Error(errorVencimiento);

  return registrarVenta(negocioId, clienteId, tasaId, items, opciones);
}

export async function listarFacturasVenta(
  negocioId: number,
  rango?: { desde: string | null; hasta: string | null }
) {
  return obtenerFacturasVenta(negocioId, rango);
}
