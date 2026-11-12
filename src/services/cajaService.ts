import {
  registrarIngresoManual,
  type IngresoManualData,
  type Moneda,
  type UbicacionCaja,
} from '../db/repositories/cajaRepo';

/** Registra dinero recibido que no proviene de una factura. */
export async function crearIngresoManual(data: IngresoManualData) {
  return registrarIngresoManual(data);
}

export type { IngresoManualData, Moneda, UbicacionCaja };
