import { eq, sql } from 'drizzle-orm';
import { factura } from '../schema';

/**
 * Genera el siguiente número correlativo de factura (`F-00001` / `C-00001`).
 * Se ejecuta dentro de la misma transacción que crea la factura.
 */
export async function generarNumeroFactura(tx: any, tipo: 'venta' | 'compra'): Promise<string> {
  const prefijo = tipo === 'venta' ? 'F' : 'C';
  const filas = await tx
    .select({ total: sql<number>`COUNT(*)` })
    .from(factura)
    .where(eq(factura.tipo, tipo));
  const siguiente = (Number(filas[0]?.total) || 0) + 1;
  return `${prefijo}-${String(siguiente).padStart(5, '0')}`;
}
