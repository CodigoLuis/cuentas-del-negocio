import {
  listarConversiones,
  registrarConversion,
  type RegistrarConversionData,
} from '../db/repositories/conversionRepo';

export async function crearConversion(data: RegistrarConversionData) {
  if (!data.negocioId) throw new Error('No hay un negocio configurado.');
  if (data.fecha && Number.isNaN(new Date(data.fecha).getTime())) {
    throw new Error('La fecha de la conversión no es válida.');
  }
  return registrarConversion(data);
}

export async function listarConversionesNegocio(negocioId: number) {
  return listarConversiones(negocioId);
}
