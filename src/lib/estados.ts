import type { EstadoProducto } from '../db/repositories/productoRepo';

/** Estados que se eligen por defecto al iniciar una venta o una compra. */
const PREFERIDOS = ['Seleccionado/a', 'Seleccionada', 'Limpio/a', 'Limpia'];

/**
 * Devuelve el estado inicial más razonable del catálogo.
 * Evita que un estado de descarte (como "Dañado/a") quede seleccionado solo
 * porque es el primero en orden alfabético.
 */
export function estadoInicial(estados: EstadoProducto[]): EstadoProducto | null {
  for (const nombre of PREFERIDOS) {
    const encontrado = estados.find((estado) => estado.nombre === nombre);
    if (encontrado) return encontrado;
  }
  return estados[0] ?? null;
}
