import {
  listarCompras,
  registrarCompra,
  type ItemCompra,
  type RegistrarCompraData,
} from '../db/repositories/compraRepo';
import { validarVencimientoIso } from '../lib/format';

export type { ItemCompra };

/** Valida y registra una compra de mercancía. */
export async function crearCompra(data: RegistrarCompraData) {
  if (!data.proveedorId) throw new Error('Debes seleccionar un proveedor.');
  if (!data.tasaId) throw new Error('No hay una tasa de cambio registrada.');
  if (data.items.length === 0) throw new Error('Agrega al menos un producto.');
  if (data.fecha && Number.isNaN(new Date(data.fecha).getTime())) {
    throw new Error('La fecha de la compra no es válida.');
  }
  if (data.tasaBsUsd !== undefined && (!Number.isFinite(data.tasaBsUsd) || data.tasaBsUsd <= 0)) {
    throw new Error('La tasa de la compra debe ser un número mayor a 0.');
  }
  if (data.contado && data.pagoInicial) {
    throw new Error('El pago inicial solo aplica a compras fiadas.');
  }
  if (data.pagoInicial) {
    if (!Number.isFinite(data.pagoInicial.montoUsd) || data.pagoInicial.montoUsd <= 0) {
      throw new Error('El pago inicial debe ser mayor a 0.');
    }
    const total = data.items.reduce((acc, item) => acc + item.cantidad * item.costoUnitarioUsd, 0);
    if (data.pagoInicial.montoUsd > total + 0.0001) {
      throw new Error('El pago inicial no puede superar el total de la compra.');
    }
  }
  const errorVencimiento = validarVencimientoIso(
    data.fechaVencimiento,
    data.fecha ?? new Date().toISOString()
  );
  if (errorVencimiento) throw new Error(errorVencimiento);

  return registrarCompra(data);
}

export async function listarComprasNegocio(
  negocioId: number,
  rango?: { desde: string | null; hasta: string | null }
) {
  return listarCompras(negocioId, rango);
}
