import { desc } from 'drizzle-orm';
import { db } from '../client';
import { tasaCambio } from '../schema';

export type TasaRegistrada = typeof tasaCambio.$inferSelect;

/** Registra una nueva tasa de cambio manual. */
export async function registrarTasa(
  tasaBsUsd: number,
  nota?: string,
  fecha?: string
): Promise<TasaRegistrada> {
  if (!Number.isFinite(tasaBsUsd) || tasaBsUsd <= 0) {
    throw new Error('La tasa debe ser un número mayor a 0.');
  }
  const registradaEn = fecha ?? new Date().toISOString();
  if (Number.isNaN(new Date(registradaEn).getTime())) {
    throw new Error('La fecha de la tasa no es válida.');
  }

  const [nuevaTasa] = await db
    .insert(tasaCambio)
    .values({
      tasaBsUsd,
      fuente: 'manual',
      registradaEn,
      nota: nota?.trim() || null,
    })
    .returning();

  return nuevaTasa;
}

/** Devuelve la tasa más reciente o `null` si aún no hay ninguna. */
export async function obtenerUltimaTasa(): Promise<TasaRegistrada | null> {
  const tasas = await db
    .select()
    .from(tasaCambio)
    .orderBy(desc(tasaCambio.registradaEn), desc(tasaCambio.id))
    .limit(1);
  return tasas[0] ?? null;
}

/** Historial de tasas, de la más reciente a la más antigua. */
export async function listarTasas(limite = 20): Promise<TasaRegistrada[]> {
  return db
    .select()
    .from(tasaCambio)
    .orderBy(desc(tasaCambio.registradaEn), desc(tasaCambio.id))
    .limit(limite);
}
