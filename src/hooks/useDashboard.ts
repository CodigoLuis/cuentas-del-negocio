import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { obtenerResumenDashboard } from '../db/repositories/resumenRepo';

export function useDashboard() {
  const [data, setData] = useState<Awaited<ReturnType<typeof obtenerResumenDashboard>>>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    try {
      setError(null);
      const resumen = await obtenerResumenDashboard();
      setData(resumen);
    } catch (e: any) {
      console.error('Error cargando dashboard:', e);
      setError(e?.message ?? 'No se pudo cargar el resumen.');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      cargar();
    }, [cargar])
  );

  return { data, loading, error, recargar: cargar };
}
