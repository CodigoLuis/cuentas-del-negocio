import { db } from '../db/client';
import {
  cajaMovimiento,
  categoriaProducto,
  estadoProducto,
  negocio,
  persona,
  tasaCambio,
} from '../db/schema';

interface OnboardingData {
  nombreDueno: string;
  nombreNegocio: string;
  tasa: number;
  capitalUsd: number;
  capitalBs: number;
  capitalBanco: number;
}

const ESTADOS_INICIALES = [
  'Limpio/a',
  'Sucio/a',
  'Seleccionado/a',
  'Verde',
  'Maduro/a',
  'Fresco/a',
  'Tierno/a',
  'Pintón/a',
  'Pasado/a',
  'Dañado/a',
];
const CATEGORIAS_INICIALES = [
  'Frutas',
  'Verduras',
  'Tubérculos',
  'Granos',
  'Lácteos',
  'Carnes',
  'Charcutería',
  'Bebidas',
  'Limpieza',
  'Otros',
];

/**
 * Crea el negocio, el dueño, la tasa inicial, el capital de apertura y los
 * estados de producto básicos. Todo dentro de una transacción.
 */
export async function crearNegocioInicial(data: OnboardingData) {
  const nombreDueno = data.nombreDueno.trim();
  const nombreNegocio = data.nombreNegocio.trim();

  if (!nombreDueno) throw new Error('El nombre del dueño es obligatorio.');
  if (!nombreNegocio) throw new Error('El nombre del negocio es obligatorio.');
  if (!Number.isFinite(data.tasa) || data.tasa <= 0) {
    throw new Error('La tasa debe ser un número mayor a 0.');
  }
  if (!Number.isFinite(data.capitalUsd) || data.capitalUsd < 0) {
    throw new Error('El capital en dólares no puede ser negativo.');
  }
  if (!Number.isFinite(data.capitalBs) || data.capitalBs < 0) {
    throw new Error('El capital en bolívares no puede ser negativo.');
  }
  if (!Number.isFinite(data.capitalBanco) || data.capitalBanco < 0) {
    throw new Error('El capital en banco no puede ser negativo.');
  }

  const fechaActual = new Date().toISOString();

  return db.transaction(async (tx) => {
    const negociosExistentes = await tx.select({ id: negocio.id }).from(negocio).limit(1);
    if (negociosExistentes.length > 0) {
      throw new Error(
        'Ya existe un negocio configurado. No se puede ejecutar la configuración inicial dos veces.'
      );
    }

    const [nuevaPersona] = await tx
      .insert(persona)
      .values({
        nombre: nombreDueno,
        esDueno: true,
        esCliente: false,
        esProveedor: false,
        activo: true,
        creadoEn: fechaActual,
      })
      .returning();

    const [nuevoNegocio] = await tx
      .insert(negocio)
      .values({
        personaId: nuevaPersona.id,
        nombreComercial: nombreNegocio,
        controlInventarioActivo: true,
        actualizadoEn: fechaActual,
      })
      .returning();

    const [nuevaTasa] = await tx
      .insert(tasaCambio)
      .values({
        tasaBsUsd: data.tasa,
        fuente: 'manual',
        registradaEn: fechaActual,
        nota: 'Tasa inicial',
      })
      .returning();

    const movimientos: (typeof cajaMovimiento.$inferInsert)[] = [];

    if (data.capitalUsd > 0) {
      movimientos.push({
        negocioId: nuevoNegocio.id,
        fecha: fechaActual,
        moneda: 'USD',
        ubicacion: 'divisas',
        tipo: 'ingreso',
        monto: data.capitalUsd,
        tasaId: nuevaTasa.id,
        montoUsdEquivalente: data.capitalUsd,
        nota: 'Capital inicial',
        creadoEn: fechaActual,
      });
    }

    if (data.capitalBs > 0) {
      movimientos.push({
        negocioId: nuevoNegocio.id,
        fecha: fechaActual,
        moneda: 'VES',
        ubicacion: 'efectivo',
        tipo: 'ingreso',
        monto: data.capitalBs,
        tasaId: nuevaTasa.id,
        montoUsdEquivalente: data.capitalBs / data.tasa,
        nota: 'Capital inicial en efectivo',
        creadoEn: fechaActual,
      });
    }

    if (data.capitalBanco > 0) {
      movimientos.push({
        negocioId: nuevoNegocio.id,
        fecha: fechaActual,
        moneda: 'VES',
        ubicacion: 'banco',
        tipo: 'ingreso',
        monto: data.capitalBanco,
        tasaId: nuevaTasa.id,
        montoUsdEquivalente: data.capitalBanco / data.tasa,
        nota: 'Capital inicial en banco',
        creadoEn: fechaActual,
      });
    }

    if (movimientos.length > 0) {
      await tx.insert(cajaMovimiento).values(movimientos);
    }

    const estadosExistentes = await tx
      .select({ id: estadoProducto.id })
      .from(estadoProducto)
      .limit(1);

    if (estadosExistentes.length === 0) {
      await tx.insert(estadoProducto).values(
        ESTADOS_INICIALES.map((nombre) => ({
          nombre,
          activo: true,
          creadoEn: fechaActual,
        }))
      );
    }

    const categoriasExistentes = await tx
      .select({ id: categoriaProducto.id })
      .from(categoriaProducto)
      .limit(1);

    if (categoriasExistentes.length === 0) {
      await tx.insert(categoriaProducto).values(
        CATEGORIAS_INICIALES.map((nombre) => ({
          nombre,
          activo: true,
          creadoEn: fechaActual,
        }))
      );
    }

    return { negocio: nuevoNegocio, tasa: nuevaTasa, persona: nuevaPersona };
  });
}
