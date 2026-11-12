import { desc, eq } from 'drizzle-orm';
import { db } from '../db/client';
import { negocio, persona, tasaCambio } from '../db/schema';

export type NegocioActual = typeof negocio.$inferSelect;
export type TasaActual = typeof tasaCambio.$inferSelect;
export type DuenoActual = typeof persona.$inferSelect;

export interface ContextoNegocio {
  negocio: NegocioActual;
  tasa: TasaActual | null;
  dueno: DuenoActual | null;
}

/** Obtiene el negocio configurado y la última tasa registrada. */
export async function obtenerContexto(): Promise<ContextoNegocio | null> {
  const negocios = await db.select().from(negocio).limit(1);
  const negocioActual = negocios[0];
  if (!negocioActual) return null;

  const tasas = await db
    .select()
    .from(tasaCambio)
    .orderBy(desc(tasaCambio.registradaEn), desc(tasaCambio.id))
    .limit(1);

  const duenos = await db
    .select()
    .from(persona)
    .where(eq(persona.id, negocioActual.personaId))
    .limit(1);

  return { negocio: negocioActual, tasa: tasas[0] ?? null, dueno: duenos[0] ?? null };
}

/**
 * Igual que `obtenerContexto`, pero falla con un mensaje claro si la app
 * todavía no está configurada. Evita operar con IDs inventados.
 */
export async function requerirContexto(): Promise<ContextoNegocio> {
  const contexto = await obtenerContexto();
  if (!contexto) {
    throw new Error('No hay un negocio configurado. Completa la configuración inicial.');
  }
  return contexto;
}

/** Devuelve la tasa actual o lanza un error si no existe. */
export async function requerirTasa(): Promise<TasaActual> {
  const contexto = await requerirContexto();
  if (!contexto.tasa) {
    throw new Error('No hay una tasa de cambio registrada. Registra la tasa del día.');
  }
  return contexto.tasa;
}
