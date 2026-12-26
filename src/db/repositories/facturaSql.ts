import { sql, type SQL } from 'drizzle-orm';

/** Alias de la tabla `factura` permitidos en las consultas del proyecto. */
type AliasFactura = 'factura' | 'f';

/**
 * Expresión SQL del saldo pendiente de una factura.
 *
 * Una factura pagada siempre tiene saldo cero, aunque no tenga abonos (caso de
 * las compras de contado). Si sigue pendiente, el saldo es el total menos los
 * abonos no anulados, sin permitir valores negativos por redondeo o sobrepago.
 *
 * Se comparte entre ventas, compras, personas y el panel para que todos usen
 * exactamente la misma regla.
 */
export function expresionSaldoFactura(alias: AliasFactura = 'factura'): SQL<number> {
  const tabla = sql.raw(alias);
  return sql<number>`CASE
    WHEN ${tabla}.estado IN ('pagada', 'anulada') THEN 0
    ELSE MAX(0, ${tabla}.total_usd - COALESCE((
      SELECT SUM(a.monto_usd)
      FROM abono a
      WHERE a.factura_id = ${tabla}.id AND a.anulado = 0
    ), 0))
  END`;
}
