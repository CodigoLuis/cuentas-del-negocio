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
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { requerirContexto } from '../../src/services/contextoService';
import { listarGastosNegocioRango } from '../../src/services/gastoService';
import { anularGastoNegocio } from '../../src/services/anulacionService';
import { Badge, Button, Card, Chip, COLORS, EmptyState } from '../../src/components/ui';
import { NumeroDecimal } from '../../src/components/NumeroDecimal';
import { SelectorPeriodo, useFiltroPeriodo } from '../../src/components/FiltroPeriodo';
import { ListaPaginadaFooter } from '../../src/components/ListaPaginadaFooter';
import { useListaVisible } from '../../src/hooks/useListaVisible';
import { etiquetaBolsillo, formatearFecha } from '../../src/lib/format';
import { fechaEnRango } from '../../src/lib/rangoFechas';
import type { GastoListado, TipoGasto } from '../../src/db/repositories/gastoRepo';

export default function ListaGastos() {
  const router = useRouter();
  const params = useLocalSearchParams<{ tipo?: string }>();
  const tipo: TipoGasto = params.tipo === 'personal' ? 'personal' : 'operativo';
  const [gastos, setGastos] = useState<GastoListado[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [anulando, setAnulando] = useState<number | null>(null);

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

  const cargar = useCallback(
    async (tipoActual: TipoGasto) => {
      try {
        setError(null);
        const contexto = await requerirContexto();
        const data = await listarGastosNegocioRango(
          contexto.negocio.id,
          tipoActual,
          rango?.desde ?? null,
          rango?.hasta ?? null
        );
        setGastos(data);
      } catch (e: any) {
        setError(e?.message ?? 'No se pudieron cargar los gastos.');
      } finally {
        setLoading(false);
      }
    },
    [rango]
  );

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      cargar(tipo);
    }, [cargar, tipo])
  );

  const cambiarTipo = (nuevo: TipoGasto) => {
    router.setParams({ tipo: nuevo });
    setLoading(true);
    cargar(nuevo);
  };

  const ejecutarAnulacion = async (gasto: GastoListado) => {
    try {
      setAnulando(gasto.id);
      const contexto = await requerirContexto();
      await anularGastoNegocio(contexto.negocio.id, gasto.tipo, gasto.id);
      await cargar(gasto.tipo);
      Alert.alert('Gasto anulado', 'El monto se revirtió correctamente en caja.');
    } catch (e: any) {
      Alert.alert('No se pudo anular', e?.message ?? 'Inténtalo de nuevo.');
    } finally {
      setAnulando(null);
    }
  };

  const confirmarAnulacion = (gasto: GastoListado) => {
    Alert.alert(
      'Anular gasto',
      'Se devolverá el monto a la caja y el gasto dejará de contar.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Continuar',
          style: 'destructive',
          onPress: () => {
            Alert.alert(
              'Confirmación final',
              '¿Confirmas que deseas anular este gasto?',
              [
                { text: 'No, volver', style: 'cancel' },
                {
                  text: 'Sí, anular',
                  style: 'destructive',
                  onPress: () => {
                    void ejecutarAnulacion(gasto);
                  },
                },
              ],
              { cancelable: true }
            );
          },
        },
      ],
      { cancelable: true }
    );
  };

  const filtrados = useMemo(
    () => gastos.filter((gasto) => (rango ? fechaEnRango(gasto.fecha, rango) : false)),
    [gastos, rango]
  );

  const listaVisible = useListaVisible(filtrados, {
    resetKey: `${rango?.desde ?? ''}|${rango?.hasta ?? ''}|${tipo}`,
  });

  const total = useMemo(
    () => filtrados.reduce((acc, gasto) => acc + gasto.montoUsd, 0),
    [filtrados]
  );

  if (loading && gastos.length === 0) {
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
            <Text style={styles.title}>
              Gastos {tipo === 'operativo' ? 'operativos' : 'personales'}
            </Text>
            <Text style={styles.subtitle}>
              Total: <NumeroDecimal valor={total} decimales={2} prefijo="$" />
            </Text>
          </View>
          <Button
            label="+ Nuevo"
            compact
            onPress={() => router.push({ pathname: '/gasto/nuevo', params: { tipo } })}
          />
        </View>
        <View style={styles.chipsRow}>
          <Chip
            label="Operativos"
            active={tipo === 'operativo'}
            onPress={() => cambiarTipo('operativo')}
          />
          <Chip
            label="Personales"
            active={tipo === 'personal'}
            onPress={() => cambiarTipo('personal')}
            tone="danger"
          />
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
          resumen={`${filtrados.length} gastos`}
        />
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <FlatList
        data={listaVisible.recortados}
        keyExtractor={(item) => `${item.tipo}-${item.id}`}
        contentContainerStyle={styles.listContent}
        ListFooterComponent={
          <ListaPaginadaFooter
            mostrados={listaVisible.mostrados}
            total={listaVisible.total}
            onVerMas={listaVisible.mostrarMas}
            etiqueta="gastos"
          />
        }
        renderItem={({ item }) => (
          <Card style={styles.card}>
            <View style={styles.cardTop}>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle}>{item.categoria}</Text>
                <Text style={styles.cardSubtitle}>
                  {formatearFecha(item.fecha)} · {etiquetaBolsillo(item.ubicacionCaja)}
                </Text>
                {item.nota ? <Text style={styles.note}>{item.nota}</Text> : null}
              </View>
              <NumeroDecimal
                valor={item.montoUsd}
                decimales={2}
                prefijo="-$"
                style={styles.amount}
              />
            </View>
            <View style={styles.cardBottom}>
              <Badge
                label={item.moneda === 'USD' ? 'Dólares' : 'Bolívares'}
                tone={item.moneda === 'USD' ? 'success' : 'neutral'}
              />
              <View style={styles.cardBottomRight}>
                <NumeroDecimal
                  valor={item.montoBs}
                  decimales={2}
                  prefijo="Bs. "
                  style={styles.bsAmount}
                />
                <Pressable
                  onPress={() => confirmarAnulacion(item)}
                  disabled={anulando === item.id}
                  accessibilityRole="button"
                >
                  <Text style={styles.anularText}>
                    {anulando === item.id ? 'Anulando...' : 'Anular'}
                  </Text>
                </Pressable>
              </View>
            </View>
          </Card>
        )}
        ListEmptyComponent={
          <EmptyState
            icon={tipo === 'operativo' ? '⛽' : '💸'}
            title="Sin gastos registrados"
            message={
              tipo === 'operativo'
                ? 'Registra combustible, peajes y otros gastos del negocio.'
                : 'Registra el dinero que retiras para tus gastos personales.'
            }
            actionLabel="Registrar gasto"
            onAction={() => router.push({ pathname: '/gasto/nuevo', params: { tipo } })}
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
  chipsRow: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 12 },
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
  bsAmount: { fontSize: 12, color: COLORS.textSecondary, fontWeight: '600' },
  cardBottomRight: { alignItems: 'flex-end', gap: 4 },
  anularText: { fontSize: 11, color: COLORS.danger, fontWeight: '800' },
  error: { color: COLORS.danger, paddingHorizontal: 20, paddingTop: 10 },
});
