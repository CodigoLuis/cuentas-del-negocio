/**
 * Formas de pago de una factura.
 *
 * Se guardan en `factura.metodo_pago` para poder mostrar en la factura cómo
 * se pagó, sin depender de los abonos. Una factura a crédito queda con
 * `null` y se muestra como "Crédito".
 */
export type FormaPagoFactura = 'credito' | 'efectivo_bs' | 'efectivo_usd' | 'transferencia';

export interface OpcionFormaPago {
  value: FormaPagoFactura;
  label: string;
  icon: string;
}

export const FORMAS_PAGO_FACTURA: OpcionFormaPago[] = [
  { value: 'credito', label: 'Crédito', icon: '📝' },
  { value: 'efectivo_bs', label: 'Efectivo Bs', icon: '💵' },
  { value: 'efectivo_usd', label: 'Efectivo USD', icon: '💵' },
  { value: 'transferencia', label: 'Transferencia', icon: '🏦' },
];

/**
 * Etiqueta legible para la forma de pago de una factura.
 *
 * Las facturas antiguas no tienen `metodoPago`; si ya estaban pagadas se
 * muestran como "Pago registrado" para no etiquetarlas por error como crédito.
 */
export function etiquetaFormaPago(forma?: string | null, estado?: string | null): string {
  switch (forma) {
    case 'efectivo_bs':
      return 'Efectivo Bs';
    case 'efectivo_usd':
      return 'Efectivo USD';
    case 'transferencia':
      return 'Transferencia';
    case 'credito':
      return 'Crédito';
    case null:
    case undefined:
      return estado === 'pagada' ? 'Pago registrado' : 'Crédito';
    default:
      return forma;
  }
}

/**
 * Indica si un documento debe mostrar montos en bolívares.
 * Es true cuando la factura se paga en bolívares o alguno de sus abonos fue en Bs.
 */
export function documentoEnBolivares(
  formaPago: string | null | undefined,
  monedas: (string | null | undefined)[] = []
): boolean {
  if (formaPago === 'efectivo_bs' || formaPago === 'transferencia') return true;
  return monedas.some((moneda) => moneda === 'VES');
}

/**
 * Traduce la forma de pago al bolsillo y método de caja.
 * Devuelve `null` para crédito, porque no hay movimiento de dinero al emitir.
 */
export function resolverFormaPago(forma: FormaPagoFactura): {
  metodo: 'efectivo' | 'banco' | 'divisas';
  moneda: 'USD' | 'VES';
  ubicacion: 'efectivo' | 'banco' | 'divisas';
} | null {
  switch (forma) {
    case 'efectivo_bs':
      return { metodo: 'efectivo', moneda: 'VES', ubicacion: 'efectivo' };
    case 'efectivo_usd':
      return { metodo: 'divisas', moneda: 'USD', ubicacion: 'divisas' };
    case 'transferencia':
      return { metodo: 'banco', moneda: 'VES', ubicacion: 'banco' };
    default:
      return null;
  }
}
