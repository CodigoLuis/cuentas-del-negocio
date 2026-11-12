import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { obtenerContexto } from '../src/services/contextoService';
import { useAppStore } from '../src/store/useAppStore';
import { COLORS } from '../src/components/ui';

export default function Index() {
  const router = useRouter();
  const setContexto = useAppStore((state) => state.setContexto);
  const setDesbloqueado = useAppStore((state) => state.setDesbloqueado);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let activo = true;

    (async () => {
      try {
        const contexto = await obtenerContexto();

        if (!activo) return;

        if (!contexto) {
          router.replace('/onboarding');
          return;
        }

        setContexto({
          negocioId: contexto.negocio.id,
          nombreNegocio: contexto.negocio.nombreComercial,
          tasaActual: Number(contexto.tasa?.tasaBsUsd) || 0,
          tasaId: contexto.tasa?.id ?? null,
        });

        // La app siempre pide PIN. Si no existe, la pantalla de PIN permite
        // crear uno nuevo sin exponer el panel.
        setDesbloqueado(false);
        router.replace('/pin');
      } catch (e: any) {
        if (!activo) return;
        setError(e?.message ?? 'No se pudo iniciar la aplicación.');
      }
    })();

    return () => {
      activo = false;
    };
  }, [router, setContexto, setDesbloqueado]);

  return (
    <View style={styles.container}>
      {error ? (
        <>
          <Text style={styles.errorTitle}>No se pudo iniciar</Text>
          <Text style={styles.errorText}>{error}</Text>
        </>
      ) : (
        <>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={styles.loadingText}>Cargando Cuentas del Negocio...</Text>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.bg,
    padding: 24,
  },
  loadingText: { marginTop: 14, fontSize: 14, color: COLORS.textSecondary },
  errorTitle: { fontSize: 18, fontWeight: '800', color: COLORS.danger, marginBottom: 8 },
  errorText: { fontSize: 13, color: COLORS.textSecondary, textAlign: 'center' },
});
