import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { calcularJornada, type JornadaResumen } from '../src/services/jornadaService';
import { requerirContexto } from '../src/services/contextoService';
import { obtenerDiasConMovimiento, type DiaMovimiento } from '../src/db/repositories/diasRepo';
import { NumeroDecimal } from '../src/components/NumeroDecimal';
import { NumeroCompacto } from '../src/components/NumeroCompacto';
import { ModalRangoConFechas } from '../src/components/ModalRangoConFechas';
import { Button, Card, COLORS, Input, KeyValueRow, SectionTitle } from '../src/components/ui';
import { formatearNumero, hoyFechaInput, parsearFechaInput } from '../src/lib/format';

function primerDiaMes(): string {
  const hoy = new Date();
  return `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-01`;
}

/**
 * Suma compras, ventas y gastos de un rango de fechas, sin restar dos veces
 * la compra: la ganancia usa el costo FIFO de lo vendido.
 */
export default function Jornada() {
  const [desde, setDesde] = useState(primerDiaMes());
  const [hasta, setHasta] = useState(hoyFechaInput());
  const [resumen, setResumen] = useState<JornadaResumen | null>(null);
  const [fechas, setFechas] = useState<DiaMovimiento[]>([]);
  const [modalFechas, setModalFechas] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const inicializado = useRef(false);

  const cargar = useCallback(
    async (inicio = desde, fin = hasta) => {
      setError(null);
      const desdeIso = parsearFechaInput(inicio);
      const hastaIso = parsearFechaInput(fin);
      if (!desdeIso || !hastaIso) {
        setError('Usa fechas válidas en formato AAAA-MM-DD.');
        setLoading(false);
        return;
      }
      if (inicio > fin) {
        setError('La fecha “Desde” no puede ser posterior a “Hasta”.');
        setLoading(false);
        return;
      }

      try {
        const data = await calcularJornada(inicio, fin);
        setResumen(data);
      } catch (e: any) {
        setError(e?.message ?? 'No se pudo calcular la jornada.');
      } finally {
        setLoading(false);
      }
    },
    [desde, hasta]
  );

  useFocusEffect(
    useCallback(() => {
      if (inicializado.current) return;
      inicializado.current = true;
      void cargar(desde, hasta);
    }, [cargar, desde, hasta])
  );

  useFocusEffect(
    useCallback(() => {
      let activo = true;
      (async () => {
        try {
          const contexto = await requerirContexto();
          const dias = await obtenerDiasConMovimiento(contexto.negocio.id);
          if (activo) setFechas(dias);
        } catch {
          // El listado de fechas es auxiliar; no bloquea la consulta principal.
        }
      })();
      return () => {
        activo = false;
      };
    }, [])
  );

  const consultar = () => {
    setLoading(true);
    void cargar();
  };

  const aplicarRango = (inicio: string, fin: string) => {
    setDesde(inicio);
    setHasta(fin);
    setModalFechas(false);
    setLoading(true);
    void cargar(inicio, fin);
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
    <>
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        <Card style={styles.introCard}>
          <Text style={styles.title}>Jornada</Text>
          <Text style={styles.subtitle}>
            Elegí un rango de fechas. Se suman las compras, ventas y gastos de ese período. La
            compra no se resta dos veces: la ganancia usa el costo de lo vendido.
          </Text>
          <Input
            label="Desde"
            value={desde}
            onChangeText={setDesde}
            placeholder="AAAA-MM-DD"
            keyboardType="numbers-and-punctuation"
            hint="Inicio del rango."
          />
          <Input
            label="Hasta"
            value={hasta}
            onChangeText={setHasta}
            placeholder="AAAA-MM-DD"
            keyboardType="numbers-and-punctuation"
            hint="Fin del rango."
          />
          <Button label="Consultar rango" onPress={consultar} loading={loading} />
          <Button
            label="Ver fechas con movimientos"
            variant="outline"
            onPress={() => setModalFechas(true)}
            style={{ marginTop: 8 }}
          />
          {error ? <Text style={styles.error}>{error}</Text> : null}
        </Card>

        {resumen ? (
          <>
            <Card style={styles.hero}>
              <Text style={styles.heroLabel}>GANANCIA NETA DEL RANGO</Text>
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
              <Text style={styles.heroFormula}>
                Ganancia bruta − mermas − gastos operativos del rango
              </Text>
            </Card>

            <SectionTitle title="Inversión" />
            <Card style={styles.card}>
              <KeyValueRow
                label={`Compras del rango (${resumen.comprasCantidad})`}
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
                value={
                  <NumeroDecimal valor={resumen.comprasPagadasUsd} decimales={2} prefijo="$" />
                }
              />
              <KeyValueRow
                label="Por pagar a proveedores"
                value={
                  <NumeroDecimal valor={resumen.comprasPorPagarUsd} decimales={2} prefijo="$" />
                }
                valueTone="danger"
              />
            </Card>

            <SectionTitle title="Ventas y cobros" />
            <Card style={styles.card}>
              <KeyValueRow
                label={`Facturas del rango (${resumen.ventasCantidad})`}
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
              <KeyValueRow
                label="Mermas de inventario"
                value={<NumeroDecimal valor={resumen.mermasUsd} decimales={2} prefijo="-$" />}
                valueTone="danger"
              />
              <View style={styles.divider} />
              <KeyValueRow
                label="Cobrado de esas facturas"
                value={
                  <NumeroDecimal valor={resumen.ventasCobradasUsd} decimales={2} prefijo="$" />
                }
                valueTone="success"
              />
              <KeyValueRow
                label="Por cobrar de esas facturas"
                value={
                  <NumeroDecimal valor={resumen.ventasPorCobrarUsd} decimales={2} prefijo="$" />
                }
                valueTone="danger"
              />
            </Card>

            <Card style={styles.card}>
              <KeyValueRow
                label="Gastos personales del rango"
                value={
                  <NumeroDecimal valor={resumen.gastosPersonalesUsd} decimales={2} prefijo="$" />
                }
              />
              <Text style={styles.note}>
                Los gastos personales no se descuentan de la ganancia del negocio. Se muestran
                aparte para que sepas cuánto salió de tu bolsillo.
              </Text>
            </Card>

            <View style={styles.legend}>
              <Text style={styles.legendText}>
                La inversión incluye las compras del rango, aunque estén fiadas. La ganancia usa el
                costo FIFO de lo vendido, no el total comprado.
              </Text>
            </View>
          </>
        ) : null}
      </ScrollView>
      <ModalRangoConFechas
        visible={modalFechas}
        fechas={fechas}
        titulo="Fechas con movimientos"
        descripcion="Toca el primer día como “Desde” y el último como “Hasta”. También puedes buscar una fecha."
        modo="compras-ventas"
        onClose={() => setModalFechas(false)}
        onApply={aplicarRango}
      />
    </>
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
