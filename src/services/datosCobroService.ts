import { eq } from 'drizzle-orm';
import { db } from '../db/client';
import { negocio } from '../db/schema';
import type { DatosCobro } from '../lib/datosCobro';
import { requerirContexto } from './contextoService';

export interface DatosCobroActuales extends DatosCobro {
  nombreNegocio: string;
}

/** Lee los datos de cobro guardados en el negocio. */
export async function obtenerDatosCobro(): Promise<DatosCobroActuales> {
  const contexto = await requerirContexto();
  const datos = contexto.negocio;

  return {
    nombreNegocio: datos.nombreComercial,
    pagoMovilBanco: datos.pagoMovilBanco ?? '',
    pagoMovilTelefono: datos.pagoMovilTelefono ?? '',
    pagoMovilCedula: datos.pagoMovilCedula ?? '',
    pagoMovilTitular: datos.pagoMovilTitular ?? '',
    transferenciaBanco: datos.transferenciaBanco ?? '',
    transferenciaCuenta: datos.transferenciaCuenta ?? '',
    transferenciaTitular: datos.transferenciaTitular ?? '',
    transferenciaDocumento: datos.transferenciaDocumento ?? '',
  };
}

/** Guarda los datos de cobro del negocio. */
export async function guardarDatosCobro(datos: DatosCobro): Promise<void> {
  const contexto = await requerirContexto();

  await db
    .update(negocio)
    .set({
      pagoMovilBanco: datos.pagoMovilBanco.trim() || null,
      pagoMovilTelefono: datos.pagoMovilTelefono.trim() || null,
      pagoMovilCedula: datos.pagoMovilCedula.trim() || null,
      pagoMovilTitular: datos.pagoMovilTitular.trim() || null,
      transferenciaBanco: datos.transferenciaBanco.trim() || null,
      transferenciaCuenta: datos.transferenciaCuenta.trim() || null,
      transferenciaTitular: datos.transferenciaTitular.trim() || null,
      transferenciaDocumento: datos.transferenciaDocumento.trim() || null,
      actualizadoEn: new Date().toISOString(),
    })
    .where(eq(negocio.id, contexto.negocio.id));
}
