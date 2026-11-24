import { useMemo, useState } from 'react';

interface OpcionesListaVisible {
  /** Cantidad de registros que se muestran inicialmente. */
  tamano?: number;
  /** Cambia cuando cambian los filtros para volver al primer bloque. */
  resetKey?: string;
}

/**
 * Mantiene una lista recortada a un bloque visible y permite ampliarla.
 * No borra ni modifica los datos: solo controla cuántos se renderizan.
 */
export function useListaVisible<T>(items: T[], opciones: OpcionesListaVisible = {}) {
  const tamano = opciones.tamano ?? 100;
  const resetKey = opciones.resetKey ?? '';
  const [paginacion, setPaginacion] = useState({ clave: resetKey, visibles: tamano });

  // Ajuste de estado en render: al cambiar los filtros se vuelve al primer bloque.
  if (paginacion.clave !== resetKey) {
    setPaginacion({ clave: resetKey, visibles: tamano });
  }

  const visibles = paginacion.clave === resetKey ? paginacion.visibles : tamano;
  const recortados = useMemo(() => items.slice(0, visibles), [items, visibles]);
  const mostrados = Math.min(visibles, items.length);

  return {
    recortados,
    mostrados,
    total: items.length,
    hayMas: items.length > visibles,
    mostrarMas: () =>
      setPaginacion((actual) => ({
        clave: resetKey,
        visibles: actual.clave === resetKey ? actual.visibles + tamano : tamano,
      })),
    reiniciar: () => setPaginacion({ clave: resetKey, visibles: tamano }),
  };
}
