import { listarTasas, obtenerUltimaTasa, registrarTasa } from '../db/repositories/tasaRepo';

/** Registra una tasa y devuelve el registro creado. */
export async function crearTasa(tasa: number, nota?: string, fecha?: string) {
  if (!Number.isFinite(tasa) || tasa <= 0) {
    throw new Error('La tasa debe ser un número mayor a 0.');
  }
  if (fecha && Number.isNaN(new Date(fecha).getTime())) {
    throw new Error('La fecha de la tasa no es válida.');
  }
  return registrarTasa(tasa, nota, fecha);
}

export async function tasaVigente() {
  return obtenerUltimaTasa();
}

export async function historialTasas(limite = 20) {
  return listarTasas(limite);
}
