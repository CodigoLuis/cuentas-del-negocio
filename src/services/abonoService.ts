import {
  obtenerAbonosFactura,
  registrarAbono,
  registrarAbonosLote,
  type MetodoPago,
  type PagoLoteData,
} from '../db/repositories/abonoRepo';

/**
 * Registra un abono o pago. Si no se indica una tasa, se usa la global
 * vigente; la tasa indicada solo aplica a este movimiento.
 */
export async function crearAbono(
  facturaId: number,
  montoUsd: number,
  metodo: MetodoPago,
  referencia?: string,
  fecha?: string,
  tasaBsUsd?: number
) {
  if (!Number.isFinite(montoUsd) || montoUsd <= 0) {
    throw new Error('El monto debe ser mayor a 0.');
  }
  if (fecha && Number.isNaN(new Date(fecha).getTime())) {
    throw new Error('La fecha del abono no es válida.');
  }
  if (tasaBsUsd !== undefined && (!Number.isFinite(tasaBsUsd) || tasaBsUsd <= 0)) {
    throw new Error('La tasa del pago debe ser un número mayor a 0.');
  }
  if (
    (metodo === 'banco' || metodo === 'pago_movil') &&
    !/^(\d{4}|\d{6})$/.test(referencia?.trim() ?? '')
  ) {
    throw new Error('Escribe los últimos 4 o 6 dígitos de la transferencia o pago móvil.');
  }

  return registrarAbono({ facturaId, montoUsd, metodo, referencia, fecha, tasaBsUsd });
}

export async function listarAbonosFactura(facturaId: number) {
  return obtenerAbonosFactura(facturaId);
}

/**
 * Registra un pago móvil o transferencia con un solo monto y varias
 * referencias asociadas. Es el flujo para cargar de una vez los códigos de
 * una operación bancaria.
 */
export async function crearPagoConReferencias(
  facturaId: number,
  montoUsd: number,
  referencias: string[],
  fecha?: string,
  tasaBsUsd?: number
) {
  const limpias = referencias.map((ref) => ref.trim()).filter(Boolean);

  if (!Number.isFinite(montoUsd) || montoUsd <= 0) {
    throw new Error('El monto debe ser mayor a 0.');
  }
  if (limpias.length === 0) {
    throw new Error('Agrega al menos una referencia.');
  }
  if (fecha && Number.isNaN(new Date(fecha).getTime())) {
    throw new Error('La fecha del pago no es válida.');
  }
  if (tasaBsUsd !== undefined && (!Number.isFinite(tasaBsUsd) || tasaBsUsd <= 0)) {
    throw new Error('La tasa del pago debe ser mayor a 0.');
  }

  return registrarAbono({
    facturaId,
    montoUsd,
    metodo: 'pago_movil',
    referencias: limpias,
    nota: 'Pago con varias referencias',
    fecha,
    tasaBsUsd,
  });
}

/**
 * Registra varios pagos de una misma factura, todos con la fecha y la tasa del
 * día elegido. Cada pago conserva su referencia y queda agrupado en un lote.
 */
export async function crearPagosLote(
  facturaId: number,
  pagos: PagoLoteData[],
  fecha?: string,
  tasaBsUsd?: number
) {
  if (!Number.isFinite(facturaId) || facturaId <= 0) {
    throw new Error('La factura no es válida.');
  }
  if (pagos.length === 0) {
    throw new Error('Agrega al menos un pago.');
  }
  if (fecha && Number.isNaN(new Date(fecha).getTime())) {
    throw new Error('La fecha de los pagos no es válida.');
  }
  if (tasaBsUsd !== undefined && (!Number.isFinite(tasaBsUsd) || tasaBsUsd <= 0)) {
    throw new Error('La tasa de los pagos debe ser mayor a 0.');
  }

  const grupoPago = `lote-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  return registrarAbonosLote({ facturaId, pagos, fecha, tasaBsUsd, grupoPago });
}
