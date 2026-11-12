import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { requerirContexto } from '../../src/services/contextoService';
import { crearTasa, historialTasas } from '../../src/services/tasaService';
import { useAppStore } from '../../src/store/useAppStore';
import { Badge, Button, Card, COLORS, Input, SectionTitle } from '../../src/components/ui';
import { NumeroDecimal } from '../../src/components/NumeroDecimal';
import { TecladoSeguro } from '../../src/components/TecladoSeguro';
import { formatearFechaHora, hoyFechaInput, parsearFechaInput } from '../../src/lib/format';
import { parsearDecimal } from '../../src/lib/numeros';
import type { TasaRegistrada } from '../../src/db/repositories/tasaRepo';

export default function NuevaTasa() {
  const router = useRouter();
  const setContexto = useAppStore((state) => state.setContexto);
  const [loading, setLoading] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [tasa, setTasa] = useState('');
  const [nota, setNota] = useState('');
  const [fecha, setFecha] = useState(hoyFechaInput());
  const [fechaError, setFechaError] = useState<string | null>(null);
  const [historial, setHistorial] = useState<TasaRegistrada[]>([]);
  const [negocioId, setNegocioId] = useState<number | null>(null);
  const [nombreNegocio, setNombreNegocio] = useState('');
  const [tasaActual, setTasaActual] = useState<TasaRegistrada | null>(null);

  const cargar = useCallback(async () => {
    try {
      const contexto = await requerirContexto();
      setNegocioId(contexto.negocio.id);
      setNombreNegocio(contexto.negocio.nombreComercial);
      setTasaActual(contexto.tasa);
      setHistorial(await historialTasas(15));
    } catch (e: any) {
      Alert.alert('Error', e?.message ?? 'No se pudo cargar la tasa.');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      cargar();
    }, [cargar])
  );

  const guardar = async () => {
    const valor = parsearDecimal(tasa);
    if (!valor || valor <= 0) {
      Alert.alert('Tasa inválida', 'Escribe una tasa mayor a 0. Usa coma para decimales.');
      return;
    }
    const fechaIso = parsearFechaInput(fecha);
    if (!fechaIso) {
      setFechaError('Usa una fecha válida en formato AAAA-MM-DD.');
      Alert.alert('Fecha inválida', 'Corrige la fecha antes de guardar la tasa.');
      return;
    }

    try {
      setGuardando(true);
      await crearTasa(valor, nota, fechaIso);
    } catch (e: any) {
      Alert.alert('Error al guardar', e?.message ?? 'No se pudo registrar la tasa.');
      return;
    } finally {
      setGuardando(false);
    }

    // La tasa ya está guardada. Si falla la recarga, no se presenta como error
    // de guardado para evitar que el usuario la registre dos veces.
    setTasa('');
    setNota('');
    setFecha(hoyFechaInput());
    setFechaError(null);

    try {
      const contexto = await requerirContexto();
      if (negocioId && contexto.tasa) {
        setContexto({
          negocioId,
          nombreNegocio,
          tasaActual: Number(contexto.tasa.tasaBsUsd),
          tasaId: contexto.tasa.id,
        });
      }
      setTasaActual(contexto.tasa);
      setHistorial(await historialTasas(15));
    } catch (error: any) {
      console.warn('La tasa se guardó, pero no se pudo refrescar la pantalla:', error);
      Alert.alert(
        'Tasa guardada',
        'La tasa se registró correctamente, pero no se pudo actualizar el historial. Vuelve a abrir la pantalla para verla.'
      );
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  return (
    <TecladoSeguro>
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        <Card style={styles.currentCard}>
          <Text style={styles.currentLabel}>TASA VIGENTE</Text>
          <NumeroDecimal
            valor={Number(tasaActual?.tasaBsUsd) || 0}
            decimales={4}
            prefijo="Bs. "
            sufijo=" / $"
            style={styles.currentValue}
          />
          <Text style={styles.currentDate}>
            {tasaActual
              ? `Registrada el ${formatearFechaHora(tasaActual.registradaEn)}`
              : 'Sin registrar'}
          </Text>
        </Card>

        <SectionTitle title="Registrar nueva tasa" />
        <Card style={styles.card}>
          <Input
            label="Nueva tasa (Bs por dólar)"
            value={tasa}
            onChangeText={setTasa}
            keyboardType="numeric"
            placeholder="Ej: 36,50"
            hint="Puedes usar coma o punto decimal."
          />
          <Input
            label="Fecha de la tasa"
            value={fecha}
            onChangeText={(valor) => {
              setFecha(valor);
              setFechaError(null);
            }}
            placeholder="AAAA-MM-DD"
            hint="Por defecto se carga la fecha de hoy. Puedes cambiarla."
            error={fechaError}
          />
          <Input
            label="Nota (opcional)"
            value={nota}
            onChangeText={setNota}
            placeholder="Ej: Tasa del Banco Central"
          />
          <Button
            label={guardando ? 'Guardando...' : 'Guardar tasa'}
            onPress={guardar}
            loading={guardando}
          />
        </Card>

        <SectionTitle title="Historial reciente" />
        {historial.length === 0 ? (
          <Text style={styles.empty}>No hay tasas registradas.</Text>
        ) : (
          historial.map((item, index) => (
            <Card key={item.id} style={styles.historyCard}>
              <View style={styles.historyTop}>
                <View style={{ flex: 1 }}>
                  <NumeroDecimal
                    valor={Number(item.tasaBsUsd)}
                    decimales={4}
                    prefijo="Bs. "
                    sufijo=" / $"
                    style={styles.historyValue}
                  />
                  <Text style={styles.historyDate}>{formatearFechaHora(item.registradaEn)}</Text>
                  {item.nota ? <Text style={styles.historyNote}>{item.nota}</Text> : null}
                </View>
                {index === 0 ? <Badge label="Vigente" tone="success" /> : null}
              </View>
            </Card>
          ))
        )}

        <Button
          label="Volver"
          variant="outline"
          onPress={() => router.back()}
          style={{ marginTop: 8 }}
        />
        <View style={{ height: 30 }} />
      </ScrollView>
    </TecladoSeguro>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: 20, paddingBottom: 60 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.bg },
  currentCard: { padding: 20, backgroundColor: COLORS.primaryDark },
  currentLabel: { fontSize: 10, fontWeight: '800', color: '#8FB8D4', letterSpacing: 1 },
  currentValue: { fontSize: 32, fontWeight: '800', color: '#FFFFFF', marginVertical: 6 },
  currentDate: { fontSize: 11, color: '#B9D7EA' },
  card: { padding: 16 },
  empty: { fontSize: 13, color: COLORS.textMuted, fontStyle: 'italic' },
  historyCard: { padding: 14, marginBottom: 8 },
  historyTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  historyValue: { fontSize: 15, fontWeight: '800', color: COLORS.text },
  historyDate: { fontSize: 11, color: COLORS.textSecondary, marginTop: 3 },
  historyNote: { fontSize: 11, color: COLORS.textMuted, marginTop: 3, fontStyle: 'italic' },
});
