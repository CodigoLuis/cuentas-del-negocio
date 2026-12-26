import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useDashboard } from '../src/hooks/useDashboard';
import { NumeroDecimal } from '../src/components/NumeroDecimal';
import { NumeroCompacto } from '../src/components/NumeroCompacto';
import { Button, Card, COLORS, EmptyState, KeyValueRow, SectionTitle } from '../src/components/ui';
import { formatearEntero } from '../src/lib/format';
import { useRouter } from 'expo-router';

export default function Analisis() {
  const router = useRouter();
  const { data, loading } = useDashboard();

  if (loading && !data) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.loadingText}>Cargando análisis...</Text>
      </View>
    );
  }

  if (!data) {
    return (
      <View style={styles.center}>
        <EmptyState
          icon="📊"
          title="Sin datos para analizar"
          message="Configura el negocio y registra movimientos para ver los indicadores."
        />
      </View>
    );
  }

  const { bolsillos, tasa } = data;
  const maxVentas = Math.max(...data.ventasPorMes.map((item) => item.totalUsd), 1);
  const partesCaja = [
    { label: 'Dólares', value: bolsillos.divisasUsd, color: COLORS.secondary },
    {
      label: 'Banco Bs',
      value: tasa > 0 ? bolsillos.bancoVes / tasa : 0,
      color: COLORS.primaryLight,
    },
    {
      label: 'Efectivo Bs',
      value: tasa > 0 ? bolsillos.efectivoVes / tasa : 0,
      color: COLORS.accent,
    },
  ];
  const totalCajaUsd = partesCaja.reduce((acc, parte) => acc + Math.max(0, parte.value), 0);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.hero}>
        <Text style={styles.heroLabel}>ANÁLISIS DEL NEGOCIO</Text>
        <NumeroCompacto
          valor={data.patrimonioUsd}
          decimales={2}
          prefijo="$"
          style={styles.heroValue}
          decimalStyle={{ color: 'rgba(255,255,255,0.55)' }}
        />
        <Text style={styles.heroSub}>Patrimonio actual en caja</Text>
      </View>

      <SectionTitle title="Balance del negocio" />
      <Card style={styles.card}>
        <KeyValueRow
          label="Por cobrar"
          value={<NumeroDecimal valor={data.porCobrarUsd} decimales={2} prefijo="$" />}
          valueTone="success"
        />
        <KeyValueRow
          label="Por pagar"
          value={<NumeroDecimal valor={data.porPagarUsd} decimales={2} prefijo="$" />}
          valueTone="danger"
        />
        <KeyValueRow
          label="Ventas del mes"
          value={<NumeroDecimal valor={data.ventasMesUsd} decimales={2} prefijo="$" />}
        />
        <KeyValueRow
          label="Ganancia bruta"
          value={<NumeroDecimal valor={data.gananciaBrutaUsd} decimales={2} prefijo="$" />}
        />
        <KeyValueRow
          label="Mermas de inventario"
          value={<NumeroDecimal valor={data.mermasUsd} decimales={2} prefijo="-$" />}
          valueTone="danger"
        />
        <KeyValueRow
          label="Gastos operativos"
          value={<NumeroDecimal valor={data.gastosOperativosUsd} decimales={2} prefijo="-$" />}
          valueTone="danger"
        />
        <View style={styles.divider} />
        <KeyValueRow
          label="Ganancia neta"
          value={<NumeroDecimal valor={data.gananciaNetaUsd} decimales={2} prefijo="$" />}
          valueTone={data.gananciaNetaUsd >= 0 ? 'success' : 'danger'}
        />
      </Card>

      <SectionTitle title="Indicadores del mes" />
      <View style={styles.metricsRow}>
        <Card style={styles.metricCard}>
          <Text style={styles.metricLabel}>VENTA PROMEDIO (TICKET)</Text>
          <NumeroDecimal
            valor={data.ticketPromedioUsd}
            decimales={2}
            prefijo="$"
            style={styles.metricValue}
          />
        </Card>
        <Card style={styles.metricCard}>
          <Text style={styles.metricLabel}>MERMAS DEL MES</Text>
          <NumeroDecimal
            valor={data.mermasMesUsd}
            decimales={2}
            prefijo="$"
            style={[styles.metricValue, { color: COLORS.danger }]}
          />
        </Card>
      </View>
      <Text style={styles.metricHint}>
        Venta promedio = total vendido en el mes ÷ cantidad de facturas.
      </Text>

      <SectionTitle title="Ventas de los últimos 6 meses" />
      <Card style={styles.chartCard}>
        <View style={styles.chartBars}>
          {data.ventasPorMes.map((item) => (
            <View key={item.mes} style={styles.chartColumn}>
              <Text style={styles.chartValue}>${formatearEntero(item.totalUsd)}</Text>
              <View style={styles.chartTrack}>
                <View
                  style={[
                    styles.chartBar,
                    { height: Math.max(4, (item.totalUsd / maxVentas) * 86) },
                  ]}
                />
              </View>
              <Text style={styles.chartLabel}>{item.etiqueta}</Text>
            </View>
          ))}
        </View>
      </Card>

      <SectionTitle title="Composición de caja" />
      <Card style={styles.compositionCard}>
        <View style={styles.stackedBar}>
          {totalCajaUsd > 0 ? (
            partesCaja.map((parte) => (
              <View
                key={parte.label}
                style={{
                  flex: Math.max(0.01, parte.value / totalCajaUsd),
                  backgroundColor: parte.color,
                }}
              />
            ))
          ) : (
            <View style={{ flex: 1, backgroundColor: COLORS.border }} />
          )}
        </View>
        <View style={styles.legendRow}>
          {partesCaja.map((parte) => {
            const porcentaje = totalCajaUsd > 0 ? (parte.value / totalCajaUsd) * 100 : 0;
            return (
              <View key={parte.label} style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: parte.color }]} />
                <Text style={styles.legendText}>
                  {parte.label}: {formatearEntero(porcentaje)}%
                </Text>
              </View>
            );
          })}
        </View>
      </Card>

      {data.facturasVencidas > 0 || data.productosSinStock > 0 ? (
        <>
          <SectionTitle title="Alertas" />
          <Card style={styles.card}>
            {data.facturasVencidas > 0 ? (
              <KeyValueRow
                label="Facturas vencidas"
                value={`${data.facturasVencidas}`}
                valueTone="danger"
              />
            ) : null}
            {data.productosSinStock > 0 ? (
              <KeyValueRow
                label="Productos sin stock"
                value={`${data.productosSinStock} de ${data.totalProductos}`}
                valueTone="danger"
              />
            ) : null}
          </Card>
        </>
      ) : null}

      <Button
        label="Ver ganancias por período"
        onPress={() => router.push('/ganancias')}
        style={{ marginTop: 16 }}
      />
      <Button
        label="Volver al inicio"
        variant="outline"
        onPress={() => router.push('/dashboard')}
        style={{ marginTop: 10 }}
      />
      <View style={{ height: 30 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: 20, paddingBottom: 60 },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.bg,
    padding: 24,
  },
  loadingText: { marginTop: 10, color: COLORS.textSecondary },
  hero: {
    backgroundColor: COLORS.primaryDark,
    borderRadius: 20,
    padding: 20,
    marginBottom: 4,
  },
  heroLabel: { fontSize: 10, fontWeight: '800', color: '#8FB8D4', letterSpacing: 1 },
  heroValue: { fontSize: 34, fontWeight: '800', color: '#FFFFFF', marginVertical: 4 },
  heroSub: { fontSize: 11, color: '#B9D7EA' },
  card: { padding: 14 },
  divider: { height: 1, backgroundColor: COLORS.border, marginVertical: 6 },
  metricsRow: { flexDirection: 'row', gap: 10 },
  metricCard: { flex: 1, padding: 14 },
  metricLabel: { fontSize: 9, fontWeight: '800', color: COLORS.textMuted, letterSpacing: 0.7 },
  metricValue: { fontSize: 19, fontWeight: '800', color: COLORS.primary, marginTop: 5 },
  metricHint: { fontSize: 10, color: COLORS.textMuted, marginTop: 6, lineHeight: 15 },
  chartCard: { padding: 16 },
  chartBars: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  chartColumn: { flex: 1, alignItems: 'center' },
  chartValue: { fontSize: 8, color: COLORS.textMuted, marginBottom: 4 },
  chartTrack: {
    width: '72%',
    height: 90,
    backgroundColor: COLORS.subtle,
    borderRadius: 5,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  chartBar: { width: '100%', backgroundColor: COLORS.primary, borderRadius: 5 },
  chartLabel: { fontSize: 10, color: COLORS.textSecondary, marginTop: 5, fontWeight: '600' },
  compositionCard: { padding: 16 },
  stackedBar: {
    height: 16,
    borderRadius: 8,
    overflow: 'hidden',
    flexDirection: 'row',
    backgroundColor: COLORS.subtle,
  },
  legendRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 12 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { fontSize: 11, color: COLORS.textSecondary },
});
