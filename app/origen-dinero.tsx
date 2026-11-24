import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { resumenOrigenDinero, type OrigenDineroFila } from '../src/db/repositories/cajaRepo';
import { requerirContexto } from '../src/services/contextoService';
import { NumeroDecimal } from '../src/components/NumeroDecimal';
import { Card, COLORS, SectionTitle } from '../src/components/ui';
import { SelectorPeriodo, useFiltroPeriodo } from '../src/components/FiltroPeriodo';

/** Resume de dónde entra y a dónde sale el dinero en un período. */
export default function OrigenDinero() {
  const [filas, setFilas] = useState<OrigenDineroFila[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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
  } = useFiltroPeriodo('semana');

  const cargar = useCallback(async () => {
    setError(null);
    try {
      const contexto = await requerirContexto();
      setFilas(
        await resumenOrigenDinero(contexto.negocio.id, rango?.desde ?? null, rango?.hasta ?? null)
      );
    } catch (e: any) {
      setError(e?.message ?? 'No se pudo cargar el origen del dinero.');
    } finally {
      setLoading(false);
    }
  }, [rango]);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      void cargar();
    }, [cargar])
  );

  const totales = useMemo(
    () => ({
      entradas: filas.reduce((acc, fila) => acc + fila.entradasUsd, 0),
      salidas: filas.reduce((acc, fila) => acc + fila.salidasUsd, 0),
    }),
    [filas]
  );

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Card style={styles.filterCard}>
        <Text style={styles.title}>Origen del dinero</Text>
        <Text style={styles.subtitle}>
          De dónde entra y a dónde sale el dinero en el período elegido.
        </Text>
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
          resumen={`${filas.length} orígenes`}
        />
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </Card>

      <Card style={styles.hero}>
        <Text style={styles.heroLabel}>BALANCE DEL PERÍODO</Text>
        <Text style={styles.heroSub}>Entradas menos salidas</Text>
        <NumeroDecimal
          valor={totales.entradas - totales.salidas}
          decimales={2}
          prefijo="$"
          style={[
            styles.heroValue,
            {
              color: totales.entradas - totales.salidas >= 0 ? '#FFFFFF' : '#FFD2CC',
            },
          ]}
          decimalStyle={{ color: 'rgba(255,255,255,0.55)' }}
        />
        <View style={styles.heroRow}>
          <Text style={styles.heroSmall}>Entradas: ${totales.entradas.toFixed(2)}</Text>
          <Text style={styles.heroSmall}>Salidas: ${totales.salidas.toFixed(2)}</Text>
        </View>
      </Card>

      <SectionTitle title="Detalle por origen" />
      {filas.length === 0 ? (
        <Text style={styles.empty}>No hay movimientos en este período.</Text>
      ) : (
        filas.map((fila) => {
          const neto = fila.entradasUsd - fila.salidasUsd;
          return (
            <Card key={fila.origen} style={styles.rowCard}>
              <View style={styles.rowTop}>
                <Text style={styles.rowTitle}>{fila.origen}</Text>
                <NumeroDecimal
                  valor={neto}
                  decimales={2}
                  prefijo="$"
                  style={[styles.rowNeto, { color: neto >= 0 ? COLORS.secondary : COLORS.danger }]}
                />
              </View>
              <View style={styles.rowDetail}>
                <Text style={styles.rowDetailText}>
                  Entradas: ${fila.entradasUsd.toFixed(2)}
                  {fila.entradasBs > 0.0001 ? ` · Bs. ${fila.entradasBs.toFixed(2)}` : ''}
                </Text>
                <Text style={styles.rowDetailText}>
                  Salidas: ${fila.salidasUsd.toFixed(2)}
                  {fila.salidasBs > 0.0001 ? ` · Bs. ${fila.salidasBs.toFixed(2)}` : ''}
                </Text>
              </View>
            </Card>
          );
        })
      )}

      <View style={styles.note}>
        <Text style={styles.noteText}>
          Las conversiones no son ingreso ni gasto: solo cambian el dinero de bolsillo. Los cobros
          de ventas incluyen ventas de contado y abonos de facturas fiadas.
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: 16, paddingBottom: 100 },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.bg,
  },
  filterCard: { padding: 16, marginBottom: 12 },
  title: { fontSize: 24, fontWeight: '800', color: COLORS.primary },
  subtitle: {
    fontSize: 12,
    color: COLORS.textSecondary,
    lineHeight: 18,
    marginTop: 4,
    marginBottom: 4,
  },
  error: { color: COLORS.danger, fontSize: 12, marginTop: 8 },
  hero: {
    backgroundColor: COLORS.primaryDark,
    padding: 18,
    borderRadius: 14,
    marginBottom: 12,
  },
  heroLabel: { fontSize: 9, fontWeight: '800', letterSpacing: 1, color: '#8FB8D4' },
  heroSub: { fontSize: 11, color: '#B9D7EA', marginTop: 3 },
  heroValue: { fontSize: 34, fontWeight: '800', marginVertical: 4 },
  heroRow: { flexDirection: 'row', gap: 16, marginTop: 4 },
  heroSmall: { fontSize: 10, color: '#B9D7EA' },
  rowCard: { padding: 14, marginBottom: 8 },
  rowTop: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  rowTitle: { flex: 1, fontSize: 14, fontWeight: '800', color: COLORS.text },
  rowNeto: { fontSize: 14, fontWeight: '800' },
  rowDetail: { marginTop: 6, gap: 2 },
  rowDetailText: { fontSize: 11, color: COLORS.textSecondary },
  empty: { fontSize: 13, color: COLORS.textMuted, fontStyle: 'italic', padding: 10 },
  note: {
    backgroundColor: COLORS.infoBg,
    borderRadius: 10,
    padding: 12,
    marginTop: 8,
  },
  noteText: { fontSize: 11, color: COLORS.textSecondary, lineHeight: 17 },
});
