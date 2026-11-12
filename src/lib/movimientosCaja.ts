import { esEntrada, type MovimientoCaja } from '../db/repositories/cajaRepo';

/** Etiqueta legible para un movimiento de caja. */
export function etiquetaMovimiento(movimiento: MovimientoCaja): string {
  if (movimiento.tipo === 'conversion_entrada') return 'Entrada por cambio de moneda';
  if (movimiento.tipo === 'conversion_salida') return 'Salida por cambio de moneda';

  const entrada = esEntrada(movimiento.tipo);
  switch (movimiento.referenciaTipo) {
    case 'abono':
      return entrada ? 'Cobro de factura' : 'Pago de compra';
    case 'compra':
      return 'Compra de mercancía';
    case 'gasto_operativo':
      return 'Gasto operativo';
    case 'gasto_personal':
      return 'Gasto personal';
    case 'venta':
      return 'Venta';
    case 'ingreso_manual':
      return 'Ingreso de dinero';
    case 'anulacion':
      return 'Anulación de movimiento';
    default:
      return entrada ? 'Ingreso' : 'Egreso';
  }
}
