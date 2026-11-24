export type SeccionMenu = 'dashboard' | 'facturas' | 'clientes' | 'compras' | 'configuracion';
/**
 * Devuelve el submenú del drawer al que pertenece una ruta.
 * Se usa tanto para el encabezado del drawer como para la barra inferior,
 * así una vista abierta desde un submenú mantiene ese submenú activo.
 */
export function obtenerSeccion(pathname: string): SeccionMenu {
  const ruta = pathname.toLowerCase();

  if (
    ruta.startsWith('/factura') ||
    ruta.startsWith('/venta') ||
    ruta.startsWith('/ganancias') ||
    ruta.startsWith('/cierres')
  ) {
    return 'facturas';
  }
  if (ruta.startsWith('/compras') || ruta.startsWith('/compra') || ruta.startsWith('/merma')) {
    return 'compras';
  }
  if (
    ruta.startsWith('/clientes') ||
    ruta.startsWith('/cliente') ||
    ruta.startsWith('/pedido') ||
    ruta.startsWith('/cartera')
  ) {
    return 'clientes';
  }
  if (
    ruta.startsWith('/configuracion') ||
    ruta.startsWith('/producto') ||
    ruta.startsWith('/estado') ||
    ruta.startsWith('/tasa') ||
    ruta.startsWith('/respaldo') ||
    ruta.startsWith('/gasto') ||
    ruta.startsWith('/conversion') ||
    ruta.startsWith('/caja/ingreso')
  ) {
    return 'configuracion';
  }

  return 'dashboard';
}

/**
 * Indica si una opción del drawer corresponde a la ruta actual.
 * Incluye las pantallas hijas para que, por ejemplo, al registrar un gasto
 * siga marcada la opción “Gastos”.
 */
export function esOpcionActiva(pathname: string, route: string): boolean {
  const ruta = pathname.toLowerCase();
  const base = route.split('?')[0].toLowerCase();

  if (ruta === base) return true;

  if (base === '/facturas') return ruta.startsWith('/factura/');
  if (base === '/compras') return ruta.startsWith('/compra/') && ruta !== '/compra/nueva';
  if (base === '/clientes') return ruta.startsWith('/cliente/') && ruta !== '/cliente/nuevo';
  if (base === '/gasto/lista') return ruta.startsWith('/gasto/');
  if (base === '/producto/lista')
    return ruta.startsWith('/producto/') || ruta.startsWith('/estado/');
  if (base === '/merma/lista') return ruta.startsWith('/merma/');
  if (base === '/pedido/lista') return ruta.startsWith('/pedido/');

  return false;
}
