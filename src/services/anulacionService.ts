import {
  anularAbono,
  anularCompra,
  anularConversion,
  anularGasto,
  anularVenta,
} from '../db/repositories/anulacionRepo';

export async function anularFacturaVenta(negocioId: number, facturaId: number) {
  return anularVenta(negocioId, facturaId);
}

export async function anularFacturaCompra(negocioId: number, facturaId: number) {
  return anularCompra(negocioId, facturaId);
}

export async function anularPagoAbono(negocioId: number, abonoId: number) {
  return anularAbono(negocioId, abonoId);
}

export async function anularGastoNegocio(
  negocioId: number,
  tipo: 'operativo' | 'personal',
  gastoId: number
) {
  return anularGasto(negocioId, tipo, gastoId);
}

export async function anularConversionMoneda(negocioId: number, conversionId: number) {
  return anularConversion(negocioId, conversionId);
}
