import { useCallback, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { calcularJornada, type JornadaResumen } from '../src/services/jornadaService';
import { NumeroDecimal } from '../src/components/NumeroDecimal';
import { NumeroCompacto } from '../src/components/NumeroCompacto';
import { Button, Card, COLORS, Input, KeyValueRow, SectionTitle } from '../src/components/ui';
import { formatearNumero, hoyFechaInput, parsearFechaInput } from '../src/lib/format';

/**
 * Compara la inversión de la compra (domingo) con las ventas y cobros de la
 * jornada de venta (lunes), sin restar dos veces la compra.
 */
export default function Jornada() {
  const [fechaCompra, setFechaCompra] = useState(hoyFechaInput());
  const [fechaVenta, setFechaVenta] = useState(hoyFechaInput());
  const [resumen, setResumen] = useState<JornadaResumen | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    setError(null);
    const compraIso = parsearFechaInput(fechaCompra);
    const ventaIso = parsearFechaInput(fechaVenta);
    if (!compraIso || !ventaIso) {
      setError('Usa fechas válidas en formato AAAA-MM-DD.');
      setLoading(false);
      return;
    }

    try {
      const data = await calcularJornada(fechaCompra, fechaVenta);
      setResumen(data);
    } catch (e: any) {
      setError(e?.message ?? 'No se pudo calcular la jornada.');
    } finally {
      setLoading(false);
    }
  }, [fechaCompra, fechaVenta]);

  useFocusEffect(
    useCallback(() => {
      void cargar();
    }, [cargar])
  );

  const consultar = () => {
    setLoading(true);
    void cargar();
  };

  if (loading && !resumen) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.loadingText}>Calculando la jornada...</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Card style={styles.introCard}>
        <Text style={styles.title}>Jornada</Text>
        <Text style={styles.subtitle}>
          Compará lo que invertiste para comprar con lo que vendiste y cobraste. La compra no se
          resta dos veces: la ganancia usa el costo de lo vendido.
        </Text>
        <Input
          label="Fecha de la compra"
          value={fechaCompra}
          onChangeText={setFechaCompra}
          placeholder="AAAA-MM-DD"
          keyboardType="numbers-and-punctuation"
          hint="Normalmente el domingo."
        />
        <Input
          label="Fecha de la venta"
          value={fechaVenta}
          onChangeText={setFechaVenta}
          placeholder="AAAA-MM-DD"
          keyboardType="numbers-and-punctuation"
          hint="Normalmente el lunes."
        />
        <Button label="Consultar jornada" onPress={consultar} loading={loading} />
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </Card>

      {resumen ? (
        <>
          <Card style={styles.hero}>
            <Text style={styles.heroLabel}>GANANCIA NETA DE LA JORNADA</Text>
            <NumeroCompacto
              valor={resumen.gananciaNetaUsd}
              decimales={2}
              prefijo="$"
              style={[
                styles.heroValue,
                { color: resumen.gananciaNetaUsd >= 0 ? '#FFFFFF' : '#FFD2CC' },
              ]}
              decimalStyle={{ color: 'rgba(255,255,255,0.55)' }}
            />
            <Text style={styles.heroSub}>
              Margen {formatearNumero(resumen.margenPct, 1)} % sobre las ventas
            </Text>
            <Text style={styles.heroFormula}>Ganancia bruta − gastos operativos de la jornada</Text>
          </Card>

          <SectionTitle title="Inversión" />
          <Card style={styles.card}>
            <KeyValueRow
              label={`Compras del día (${resumen.comprasCantidad})`}
              value={<NumeroDecimal valor={resumen.comprasTotalUsd} decimales={2} prefijo="$" />}
            />
            <KeyValueRow
              label="Gastos operativos"
              value={
                <NumeroDecimal valor={resumen.gastosOperativosUsd} decimales={2} prefijo="$" />
              }
              valueTone="danger"
            />
            <View style={styles.divider} />
            <KeyValueRow
              label="Inversión total"
              value={
                <NumeroDecimal
                  valor={resumen.inversionUsd}
                  decimales={2}
                  prefijo="$"
                  style={styles.totalValue}
                />
              }
            />
            <KeyValueRow
              label="Pagado a proveedores"
              value={<NumeroDecimal valor={resumen.comprasPagadasUsd} decimales={2} prefijo="$" />}
            />
            <KeyValueRow
              label="Por pagar a proveedores"
              value={<NumeroDecimal valor={resumen.comprasPorPagarUsd} decimales={2} prefijo="$" />}
              valueTone="danger"
            />
          </Card>

          <SectionTitle title="Ventas y cobros" />
          <Card style={styles.card}>
            <KeyValueRow
              label={`Facturas del día (${resumen.ventasCantidad})`}
              value={<NumeroDecimal valor={resumen.ventasTotalUsd} decimales={2} prefijo="$" />}
              valueTone="success"
            />
            <KeyValueRow
              label="Costo de lo vendido"
              value={<NumeroDecimal valor={resumen.costoVendidoUsd} decimales={2} prefijo="$" />}
              valueTone="danger"
            />
            <KeyValueRow
              label="Ganancia bruta"
              value={<NumeroDecimal valor={resumen.gananciaBrutaUsd} decimales={2} prefijo="$" />}
              valueTone={resumen.gananciaBrutaUsd >= 0 ? 'success' : 'danger'}
            />
            <View style={styles.divider} />
            <KeyValueRow
              label="Cobrado de esas facturas"
              value={<NumeroDecimal valor={resumen.ventasCobradasUsd} decimales={2} prefijo="$" />}
              valueTone="success"
            />
            <KeyValueRow
              label="Por cobrar de esas facturas"
              value={<NumeroDecimal valor={resumen.ventasPorCobrarUsd} decimales={2} prefijo="$" />}
              valueTone="danger"
            />
          </Card>

          <Card style={styles.card}>
            <KeyValueRow
              label="Gastos personales de la jornada"
              value={
                <NumeroDecimal valor={resumen.gastosPersonalesUsd} decimales={2} prefijo="$" />
              }
            />
            <Text style={styles.note}>
              Los gastos personales no se descuentan de la ganancia del negocio. Se muestran aparte
              para que sepas cuánto salió de tu bolsillo.
            </Text>
          </Card>

          <View style={styles.legend}>
            <Text style={styles.legendText}>
              La inversión incluye las compras del día, aunque estén fiadas. La ganancia usa el
              costo FIFO de lo vendido, no el total comprado.
            </Text>
          </View>
        </>
      ) : null}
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
    padding: 20,
  },
  loadingText: { marginTop: 12, color: COLORS.textSecondary, fontSize: 13 },
  introCard: { padding: 16, marginBottom: 12 },
  title: { fontSize: 24, fontWeight: '800', color: COLORS.primary },
  subtitle: {
    fontSize: 12,
    color: COLORS.textSecondary,
    lineHeight: 18,
    marginTop: 4,
    marginBottom: 12,
  },
  error: { color: COLORS.danger, fontSize: 12, marginTop: 8, lineHeight: 17 },
  hero: {
    backgroundColor: COLORS.primaryDark,
    padding: 18,
    borderRadius: 14,
    marginBottom: 12,
  },
  heroLabel: { fontSize: 9, fontWeight: '800', letterSpacing: 1, color: '#8FB8D4' },
  heroValue: { fontSize: 34, fontWeight: '800', marginVertical: 4 },
  heroSub: { fontSize: 11, color: '#B9D7EA' },
  heroFormula: { fontSize: 9, color: '#8FB8D4', marginTop: 6 },
  card: { padding: 16, marginBottom: 12 },
  divider: { height: 1, backgroundColor: COLORS.border, marginVertical: 6 },
  totalValue: { fontWeight: '800', color: COLORS.primary },
  note: { fontSize: 11, color: COLORS.textSecondary, lineHeight: 16, marginTop: 8 },
  legend: {
    backgroundColor: COLORS.infoBg,
    borderRadius: 10,
    padding: 12,
    marginBottom: 20,
  },
  legendText: { fontSize: 11, color: COLORS.textSecondary, lineHeight: 17 },
});
