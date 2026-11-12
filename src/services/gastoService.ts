import {
  listarGastos,
  registrarGasto,
  totalesGastos,
  type RegistrarGastoData,
  type TipoGasto,
} from '../db/repositories/gastoRepo';

export async function crearGasto(data: RegistrarGastoData) {
  if (!data.negocioId) throw new Error('No hay un negocio configurado.');
  if (!Number.isFinite(data.montoUsd) || data.montoUsd <= 0) {
    throw new Error('El monto del gasto debe ser mayor a 0.');
  }
  if (data.fecha && Number.isNaN(new Date(data.fecha).getTime())) {
    throw new Error('La fecha del gasto no es válida.');
  }
  return registrarGasto(data);
}

export async function listarGastosNegocio(negocioId: number, tipo: TipoGasto, limite?: number) {
  return listarGastos(negocioId, tipo, limite);
}

export async function resumenGastos(negocioId: number) {
  return totalesGastos(negocioId);
}
