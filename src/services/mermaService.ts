import {
  anularMerma,
  listarMermas,
  registrarMerma,
  type AnularMermaData,
  type RegistrarMermaData,
} from '../db/repositories/mermaRepo';

export type { AnularMermaData, RegistrarMermaData };

/** Valida y registra una merma de inventario. */
export async function crearMerma(data: RegistrarMermaData) {
  if (!data.negocioId) throw new Error('No se encontró el negocio.');
  if (!data.productoBaseId) throw new Error('Debes seleccionar un producto.');
  if (!Number.isFinite(data.cantidad) || data.cantidad <= 0) {
    throw new Error('La cantidad de la merma debe ser mayor a 0.');
  }
  if (!data.motivo.trim()) throw new Error('Escribe el motivo de la merma.');
  if (data.fecha && Number.isNaN(new Date(data.fecha).getTime())) {
    throw new Error('La fecha de la merma no es válida.');
  }

  return registrarMerma(data);
}

export async function listarMermasNegocio(negocioId: number) {
  return listarMermas(negocioId);
}

/** Anula una merma y devuelve su cantidad al stock disponible. */
export async function anularMermaNegocio(data: AnularMermaData) {
  if (!data.negocioId) throw new Error('No se encontró el negocio.');
  if (!data.grupo) throw new Error('No se pudo identificar la merma.');
  if (!data.productoBaseId) throw new Error('No se pudo identificar el producto.');
  if (!data.motivo.trim()) throw new Error('No se pudo identificar el motivo de la merma.');

  return anularMerma(data);
}
