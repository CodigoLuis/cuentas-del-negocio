import { create } from 'zustand';

interface AppState {
  hasNegocio: boolean;
  desbloqueado: boolean;
  operacionExterna: boolean;
  negocioId: number | null;
  nombreNegocio: string;
  tasaActual: number;
  tasaId: number | null;
  setHasNegocio: (value: boolean) => void;
  setDesbloqueado: (value: boolean) => void;
  setOperacionExterna: (value: boolean) => void;
  setContexto: (contexto: {
    negocioId: number;
    nombreNegocio: string;
    tasaActual: number;
    tasaId: number | null;
  }) => void;
  limpiarContexto: () => void;
}

/**
 * Estado global mínimo de la sesión. La base de datos sigue siendo la fuente
 * de verdad; este store solo evita repetir lecturas en la UI.
 */
export const useAppStore = create<AppState>((set) => ({
  hasNegocio: false,
  desbloqueado: false,
  operacionExterna: false,
  negocioId: null,
  nombreNegocio: '',
  tasaActual: 0,
  tasaId: null,
  setHasNegocio: (value) => set({ hasNegocio: value }),
  setDesbloqueado: (value) => set({ desbloqueado: value }),
  setOperacionExterna: (value) => set({ operacionExterna: value }),
  setContexto: (contexto) =>
    set({
      hasNegocio: true,
      negocioId: contexto.negocioId,
      nombreNegocio: contexto.nombreNegocio,
      tasaActual: contexto.tasaActual,
      tasaId: contexto.tasaId,
    }),
  limpiarContexto: () =>
    set({
      hasNegocio: false,
      desbloqueado: false,
      operacionExterna: false,
      negocioId: null,
      nombreNegocio: '',
      tasaActual: 0,
      tasaId: null,
    }),
}));
