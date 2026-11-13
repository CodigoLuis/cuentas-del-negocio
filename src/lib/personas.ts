import type { Persona } from '../db/repositories/personaRepo';

/**
 * Texto corto para distinguir personas con nombres parecidos en un selector.
 * Muestra cédula/RIF y teléfono cuando existen.
 */
export function descripcionPersona(persona: Pick<Persona, 'documentoId' | 'telefono'>): string {
  const documento = persona.documentoId?.trim();
  const telefono = persona.telefono?.trim();
  const partes = [
    documento ? `C.I./RIF: ${documento}` : null,
    telefono ? `Tel: ${telefono}` : null,
  ].filter(Boolean) as string[];

  return partes.length > 0 ? partes.join(' · ') : 'Sin cédula ni teléfono';
}
