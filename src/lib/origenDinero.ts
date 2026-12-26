/**
 * Clasifica un movimiento de caja dentro del resumen de origen del dinero.
 * Las conversiones se muestran aparte porque no son ingreso ni gasto.
 */
export function categoriaOrigenDinero(
  tipoMovimiento: string,
  referenciaTipo: string | null | undefined,
  facturaTipo: string | null | undefined
): string {
  if (tipoMovimiento.startsWith('conversion')) return 'Conversiones';
  if (referenciaTipo === 'compra') return 'Compras de mercancía';
  if (referenciaTipo === 'gasto_operativo' || referenciaTipo === 'gasto_personal') return 'Gastos';
  if (referenciaTipo === 'ajuste') return 'Ajustes y devoluciones';
  if (referenciaTipo === 'abono') {
    return facturaTipo === 'compra' ? 'Pagos a proveedores' : 'Cobros de ventas';
  }
  if (referenciaTipo === 'ingreso_manual') return 'Ingresos manuales';
  if (referenciaTipo === 'anulacion') return 'Anulaciones';
  return 'Otros movimientos';
}
