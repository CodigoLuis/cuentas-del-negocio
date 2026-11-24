import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { requerirContexto } from '../../src/services/contextoService';
import { anularMermaNegocio, listarMermasNegocio } from '../../src/services/mermaService';
import { exportarMermasExcel } from '../../src/services/excelService';
import { Badge, Button, Card, COLORS, EmptyState } from '../../src/components/ui';
import { NumeroDecimal } from '../../src/components/NumeroDecimal';
import { SelectorPeriodo, useFiltroPeriodo } from '../../src/components/FiltroPeriodo';
import { ListaPaginadaFooter } from '../../src/components/ListaPaginadaFooter';
import { useListaVisible } from '../../src/hooks/useListaVisible';
import { formatearFecha } from '../../src/lib/format';
import { fechaEnRango } from '../../src/lib/rangoFechas';
import type { MermaListado } from '../../src/db/repositories/mermaRepo';

export default function ListaMermas() {
  const router = useRouter();
  const [mermas, setMermas] = useState<MermaListado[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [anulando, setAnulando] = useState<string | null>(null);
  const [exportandoExcel, setExportandoExcel] = useState(false);

  const {
    preset,
    setPreset,
    diaCustom,
    setDiaCustom,
    desdeCustom,
    setDesdeCustom,
    hastaCustom,
    setHastaCustom,
    rango,
  } = useFiltroPeriodo('mes');

  const cargar = useCallback(async (mostrarError = true) => {
    try {
      setError(null);
      const contexto = await requerirContexto();
      const data = await listarMermasNegocio(contexto.negocio.id);
      setMermas(data);
      return true;
    } catch (e: any) {
      if (mostrarError) setError(e?.message ?? 'No se pudieron cargar las mermas.');
      return false;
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

  const filtradas = useMemo(
    () => mermas.filter((merma) => (rango ? fechaEnRango(merma.fecha, rango) : false)),
    [mermas, rango]
  );

  const listaVisible = useListaVisible(filtradas, {
    resetKey: `${rango?.desde ?? ''}|${rango?.hasta ?? ''}`,
  });

  const total = useMemo(
    () => filtradas.reduce((acc, merma) => acc + merma.costoTotalUsd, 0),
    [filtradas]
  );

  const exportarExcel = async () => {
    try {
      setExportandoExcel(true);
      const contexto = await requerirContexto();
      await exportarMermasExcel(filtradas, contexto, rango ?? undefined);
    } catch (e: any) {
      Alert.alert('No se pudo compartir el Excel', e?.message ?? 'Inténtalo de nuevo.');
    } finally {
      setExportandoExcel(false);
    }
  };

  const ejecutarAnulacion = async (merma: MermaListado) => {
    try {
      setAnulando(merma.grupo);
      const contexto = await requerirContexto();
      await anularMermaNegocio({
        negocioId: contexto.negocio.id,
        grupo: merma.grupo,
        productoBaseId: merma.productoBaseId,
        estadoId: merma.estadoId,
        motivo: merma.motivo,
        fecha: merma.fecha,
      });
      const actualizado = await cargar(false);
      Alert.alert(
        'Merma anulada',
        actualizado
          ? 'La cantidad volvió al stock disponible.'
          : 'La merma se anuló, pero no se pudo refrescar la lista. Vuelve a abrir la pantalla para verla.'
      );
    } catch (e: any) {
      Alert.alert('No se pudo anular la merma', e?.message ?? 'Inténtalo de nuevo.');
    } finally {
      setAnulando(null);
    }
  };

  const confirmarAnulacion = (merma: MermaListado) => {
    Alert.alert(
      'Anular merma',
      `Se devolverán ${merma.cantidad} ${merma.unidad} de ${merma.producto} al stock.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Continuar',
          style: 'destructive',
          onPress: () => {
            Alert.alert(
              'Confirmación final',
              '¿Confirmas que deseas anular esta merma? No se recalcularán ventas anteriores.',
              [
                { text: 'No, volver', style: 'cancel' },
                {
                  text: 'Sí, anular',
                  style: 'destructive',
                  onPress: () => {
                    void ejecutarAnulacion(merma);
                  },
                },
              ]
            );
          },
        },
      ]
    );
  };

  if (loading && mermas.length === 0) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Mermas de inventario</Text>
            <Text style={styles.subtitle}>
              Costo registrado: <NumeroDecimal valor={total} decimales={2} prefijo="$" />
            </Text>
          </View>
          <Button label="+ Nueva" compact onPress={() => router.push('/merma/nueva')} />
        </View>
        <SelectorPeriodo
          preset={preset}
          onPreset={setPreset}
          dia={diaCustom}
          onDia={setDiaCustom}
          desde={desdeCustom}
          onDesde={setDesdeCustom}
          hasta={hastaCustom}
          onHasta={setHastaCustom}
          rango={rango}
          resumen={`${filtradas.length} mermas`}
        />
        <Button
          label={exportandoExcel ? 'Generando Excel...' : 'Compartir Excel'}
          variant="outline"
          compact
          icon="📤"
          onPress={exportarExcel}
          loading={exportandoExcel}
          style={{ marginTop: 8 }}
        />
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <FlatList
        data={listaVisible.recortados}
        keyExtractor={(item) =>
          `${item.grupo}-${item.producto}-${item.estado ?? 'sin-estado'}-${item.motivo}`
        }
        contentContainerStyle={styles.listContent}
        ListFooterComponent={
          <ListaPaginadaFooter
            mostrados={listaVisible.mostrados}
            total={listaVisible.total}
            onVerMas={listaVisible.mostrarMas}
            etiqueta="mermas"
          />
        }
        renderItem={({ item }) => (
          <Card style={styles.card}>
            <View style={styles.cardTop}>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle}>{item.producto}</Text>
                <Text style={styles.cardSubtitle}>
                  {formatearFecha(item.fecha)}
                  {item.estado ? ` · ${item.estado}` : ''}
                </Text>
                <Text style={styles.note}>{item.motivo}</Text>
              </View>
              <NumeroDecimal
                valor={item.costoTotalUsd}
                decimales={2}
                prefijo="-$"
                style={styles.amount}
              />
            </View>
            <View style={styles.cardBottom}>
              <View style={styles.cardMeta}>
                <Badge label="Merma" tone="danger" />
                <Text style={styles.quantity}>
                  {item.cantidad} {item.unidad}
                </Text>
              </View>
              <Pressable
                onPress={() => confirmarAnulacion(item)}
                disabled={anulando === item.grupo}
              >
                <Text style={styles.anularText}>
                  {anulando === item.grupo ? 'Anulando...' : 'Anular'}
                </Text>
              </Pressable>
            </View>
          </Card>
        )}
        ListEmptyComponent={
          <EmptyState
            icon="📦"
            title="Sin mermas registradas"
            message="Registra pérdidas, vencimientos o producto dañado para mantener el stock al día."
            actionLabel="Registrar merma"
            onAction={() => router.push('/merma/nueva')}
          />
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.bg },
  header: {
    backgroundColor: COLORS.card,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  headerTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { fontSize: 24, fontWeight: '800', color: COLORS.primary },
  subtitle: { fontSize: 13, color: COLORS.textSecondary, marginTop: 2 },
  listContent: { padding: 16, paddingBottom: 60 },
  card: { padding: 14, marginBottom: 10 },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  cardTitle: { fontSize: 15, fontWeight: '800', color: COLORS.text },
  cardSubtitle: { fontSize: 12, color: COLORS.textSecondary, marginTop: 3 },
  note: { fontSize: 12, color: COLORS.textMuted, marginTop: 4, fontStyle: 'italic' },
  amount: { fontSize: 16, fontWeight: '800', color: COLORS.danger },
  cardBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  cardMeta: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  quantity: { fontSize: 13, color: COLORS.textSecondary, fontWeight: '700' },
  anularText: { fontSize: 12, color: COLORS.danger, fontWeight: '800' },
  error: { color: COLORS.danger, paddingHorizontal: 20, paddingTop: 10 },
});
