import { useEffect } from 'react';
import { db } from '../db/client';
import { negocio } from '../db/schema';
import { useAppStore } from '../store/useAppStore';

export function useNegocio() {
  const { hasNegocio, setHasNegocio } = useAppStore();

  useEffect(() => {
    async function checkNegocio() {
      try {
        const result = await db.select().from(negocio).limit(1);
        setHasNegocio(result.length > 0);
      } catch (error) {
        console.error('Error al verificar negocio:', error);
      }
    }
    checkNegocio();
  }, [setHasNegocio]);

  return { hasNegocio };
}
