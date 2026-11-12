import {
  actualizarCabeceraFactura,
  type DatosCabeceraFactura,
} from '../db/repositories/facturaRepo';

export type { DatosCabeceraFactura };

/** Edita datos de cabecera sin alterar ítems, stock, caja ni abonos. */
export async function editarCabeceraFactura(facturaId: number, datos: DatosCabeceraFactura) {
  if (!facturaId) throw new Error('No se encontró la factura.');
  if (!datos.personaId) throw new Error('Debes seleccionar una persona.');

  return actualizarCabeceraFactura(facturaId, datos);
}
