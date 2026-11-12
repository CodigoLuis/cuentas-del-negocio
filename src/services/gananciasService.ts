import { obtenerReporteGanancias } from '../db/repositories/gananciasRepo';
import type { RangoExportacion } from '../lib/rangoFechas';

/** Reporte de ganancias del negocio en un rango de fechas. */
export async function reporteDeGanancias(negocioId: number, rango: RangoExportacion) {
  return obtenerReporteGanancias(negocioId, { desde: rango.desde, hasta: rango.hasta });
}
