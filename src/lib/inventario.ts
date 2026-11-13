/** Redondeo local a 4 decimales para mantener esta utilidad sin dependencias. */
function redondear4(valor: number): number {
  if (!Number.isFinite(valor)) return 0;
  return Math.round((valor + Number.EPSILON) * 10000) / 10000;
}

export interface LoteFifo {
  id: number;
  disponible: number;
  costoUnitarioUsd: number;
}

export interface AsignacionFifo {
  loteId: number;
  cantidad: number;
  costoUnitarioUsd: number;
  costoTotalUsd: number;
}

export interface LoteConCosto {
  costoUnitarioUsd: number;
}

/**
 * Devuelve hasta `maximo` precios de compra distintos de los lotes recibidos,
 * conservando el orden en que llegan (se espera del más nuevo al más antiguo).
 * Ignora lotes sin costo válido y precios repetidos.
 */
export function ultimosPreciosDeLotes(lotes: LoteConCosto[], maximo = 3): number[] {
  const precios: number[] = [];
  for (const lote of lotes) {
    const precio = redondear4(Number(lote.costoUnitarioUsd) || 0);
    if (precio <= 0) continue;
    if (precios.includes(precio)) continue;
    precios.push(precio);
    if (precios.length >= maximo) break;
  }
  return precios;
}

export interface ResultadoAsignacionFifo {
  asignaciones: AsignacionFifo[];
  totalDisponible: number;
  faltante: number;
  costoTotalUsd: number;
}

/**
 * Reparte una cantidad entre lotes ya ordenados del mÃ¡s antiguo al mÃ¡s nuevo.
 *
 * No lanza errores: devuelve `faltante` para que cada caso de uso decida si
 * rechaza la operaciÃ³n (merma) o la valora con el Ãºltimo costo conocido (venta
 * por encima del stock).
 */
export function calcularAsignacionFifo(
  cantidad: number,
  lotes: LoteFifo[]
): ResultadoAsignacionFifo {
  const totalDisponible = redondear4(
    lotes.reduce((acc, lote) => acc + Math.max(0, Number(lote.disponible) || 0), 0)
  );

  let restante = Math.max(0, Number(cantidad) || 0);
  let costoTotalUsd = 0;
  const asignaciones: AsignacionFifo[] = [];

  for (const lote of lotes) {
    if (restante <= 0.0001) break;

    const disponible = Math.max(0, Number(lote.disponible) || 0);
    if (disponible <= 0) continue;

    const tomada = Math.min(restante, disponible);
    const costoUnitarioUsd = Number(lote.costoUnitarioUsd) || 0;
    const costoTotal = redondear4(tomada * costoUnitarioUsd);

    asignaciones.push({
      loteId: lote.id,
      cantidad: redondear4(tomada),
      costoUnitarioUsd,
      costoTotalUsd: costoTotal,
    });

    costoTotalUsd += costoTotal;
    restante -= tomada;
  }

  return {
    asignaciones,
    totalDisponible,
    faltante: redondear4(Math.max(0, restante)),
    costoTotalUsd: redondear4(costoTotalUsd),
  };
}
