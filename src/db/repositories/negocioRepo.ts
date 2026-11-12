import { eq } from 'drizzle-orm';
import { db } from '../client';
import { negocio } from '../schema';

export type NegocioRegistrado = typeof negocio.$inferSelect;

export interface DatosNegocio {
  nombreComercial: string;
  rif?: string | null;
  telefonoContacto?: string | null;
  direccionFiscal?: string | null;
  controlInventarioActivo?: boolean;
}

/** Actualiza los datos comerciales del negocio. */
export async function actualizarNegocio(
  negocioId: number,
  datos: DatosNegocio
): Promise<NegocioRegistrado> {
  if (!datos.nombreComercial.trim()) {
    throw new Error('El nombre del negocio es obligatorio.');
  }

  const [actualizado] = await db
    .update(negocio)
    .set({
      nombreComercial: datos.nombreComercial.trim(),
      rif: datos.rif?.trim() || null,
      telefonoContacto: datos.telefonoContacto?.trim() || null,
      direccionFiscal: datos.direccionFiscal?.trim() || null,
      ...(datos.controlInventarioActivo !== undefined
        ? { controlInventarioActivo: datos.controlInventarioActivo }
        : {}),
      actualizadoEn: new Date().toISOString(),
    })
    .where(eq(negocio.id, negocioId))
    .returning();

  if (!actualizado) throw new Error('No se encontró el negocio a actualizar.');
  return actualizado;
}
