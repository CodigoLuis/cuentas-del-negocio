import type { MovimientoCaja } from '../db/repositories/cajaRepo';

/** Igual que `esEntrada` de cajaRepo, sin importar el módulo de base de datos. */
function sumaAlBolsillo(tipo: string): boolean {
  return tipo === 'ingreso' || tipo === 'conversion_entrada';
}

/** Movimiento de caja con los datos de la factura asociada, si existe. */
export interface MovimientoConFactura extends MovimientoCaja {
  facturaId?: number | null;
  facturaNumero?: string | null;
  facturaTipo?: string | null;
  personaNombre?: string | null;
}

/**
 * Etiqueta legible para un movimiento de caja.
 * Cuando el movimiento pertenece a una factura (cobro, abono o compra) incluye su número.
 */
export function etiquetaMovimiento(movimiento: MovimientoConFactura): string {
  if (movimiento.tipo === 'conversion_entrada') return 'Entrada por cambio de moneda';
  if (movimiento.tipo === 'conversion_salida') return 'Salida por cambio de moneda';

  const entrada = sumaAlBolsillo(movimiento.tipo);
  const factura = movimiento.facturaNumero?.trim() || '';
  switch (movimiento.referenciaTipo) {
    case 'abono':
      if (factura) return entrada ? `Cobro de ${factura}` : `Pago de ${factura}`;
      return entrada ? 'Cobro de factura' : 'Pago de compra';
    case 'compra':
      return factura ? `Compra de mercancía ${factura}` : 'Compra de mercancía';
    case 'gasto_operativo':
      return 'Gasto operativo';
    case 'gasto_personal':
      return 'Gasto personal';
    case 'venta':
      return factura ? `Venta ${factura}` : 'Venta';
    case 'ajuste':
      return 'Devolución por ajuste de factura';
    case 'ingreso_manual':
      return 'Ingreso de dinero';
    case 'anulacion':
      return 'Anulación de movimiento';
    default:
      return entrada ? 'Ingreso' : 'Egreso';
  }
}

/** Factura a la que pertenece un movimiento de caja, si la tiene. */
export function facturaDeMovimiento(
  movimiento: MovimientoConFactura
): { id: number; etiqueta: string } | null {
  if (!movimiento.facturaId) return null;
  const tipo = movimiento.facturaTipo === 'compra' ? 'Compra' : 'Factura';
  const numero = movimiento.facturaNumero?.trim();
  const etiqueta = numero ? `${tipo} ${numero}` : `${tipo} #${movimiento.facturaId}`;
  return { id: movimiento.facturaId, etiqueta };
}
