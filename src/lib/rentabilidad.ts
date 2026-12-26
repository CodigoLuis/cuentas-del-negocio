/** Redondeo local a 4 decimales para mantener esta utilidad sin dependencias. */
function redondear4(valor: number): number {
  if (!Number.isFinite(valor)) return 0;
  return Math.round((valor + Number.EPSILON) * 10000) / 10000;
}

export interface RentabilidadFactura {
  costoUsd: number;
  gananciaUsd: number;
  margenPct: number;
}

/**
 * Calcula la ganancia bruta de una venta a partir del total facturado y del
 * costo FIFO de lo vendido. El margen se devuelve en porcentaje (0–100).
 */
export function calcularRentabilidad(totalUsd: number, costoUsd: number): RentabilidadFactura {
  const total = Math.max(0, Number(totalUsd) || 0);
  const costo = Math.max(0, Number(costoUsd) || 0);
  const ganancia = redondear4(total - costo);
  const margen = total > 0 ? Math.round((ganancia / total) * 10000) / 100 : 0;

  return { costoUsd: redondear4(costo), gananciaUsd: ganancia, margenPct: margen };
}

/**
 * Ganancia neta del negocio: ganancia bruta menos mermas y gastos operativos.
 * Los gastos personales son retiros del dueño y no se descuentan aquí.
 */
export function calcularGananciaNeta(
  gananciaBrutaUsd: number,
  mermasUsd: number,
  gastosOperativosUsd: number
): number {
  return redondear4(
    (Number(gananciaBrutaUsd) || 0) - (Number(mermasUsd) || 0) - (Number(gastosOperativosUsd) || 0)
  );
}
