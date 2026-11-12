import { eq } from 'drizzle-orm';
import { db } from '../client';
import { factura, persona } from '../schema';
import { validarVencimientoIso } from '../../lib/format';

export interface DatosCabeceraFactura {
  personaId: number;
  fechaVencimiento: string | null;
  nota: string | null;
}

/**
 * Actualiza datos de cabecera de una factura sin tocar ítems, stock, caja ni
 * abonos. Es una edición segura para corregir cliente/proveedor, vencimiento
 * o nota.
 */
export async function actualizarCabeceraFactura(facturaId: number, datos: DatosCabeceraFactura) {
  const facturas = await db.select().from(factura).where(eq(factura.id, facturaId)).limit(1);
  const actual = facturas[0];
  if (!actual) throw new Error('La factura no existe.');
  if (actual.estado === 'anulada') throw new Error('La factura está anulada.');

  const personas = await db.select().from(persona).where(eq(persona.id, datos.personaId)).limit(1);
  const personaSeleccionada = personas[0];
  if (!personaSeleccionada) throw new Error('La persona seleccionada no existe.');
  if (actual.tipo === 'venta' && !personaSeleccionada.esCliente) {
    throw new Error('La persona seleccionada no está marcada como cliente.');
  }
  if (actual.tipo === 'compra' && !personaSeleccionada.esProveedor) {
    throw new Error('La persona seleccionada no está marcada como proveedor.');
  }

  if (datos.fechaVencimiento) {
    const errorVencimiento = validarVencimientoIso(datos.fechaVencimiento, actual.fechaEmision);
    if (errorVencimiento) throw new Error(errorVencimiento);
  }

  const [actualizada] = await db
    .update(factura)
    .set({
      personaId: datos.personaId,
      fechaVencimiento: datos.fechaVencimiento,
      nota: datos.nota?.trim() || null,
    })
    .where(eq(factura.id, facturaId))
    .returning();

  return actualizada;
}
