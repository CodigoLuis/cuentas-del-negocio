import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { requerirContexto } from '../src/services/contextoService';
import { reporteDeGanancias } from '../src/services/gananciasService';
import type { ReporteGanancias } from '../src/db/repositories/gananciasRepo';
import {
  rangoAnioActual,
  rangoMesActual,
  rangoPersonalizado,
  rangoSemanaActual,
  type RangoExportacion,
} from '../src/lib/rangoFechas';
import {
  Button,
  Card,
  Chip,
  COLORS,
  EmptyState,
  Input,
  KeyValueRow,
  SectionTitle,
} from '../src/components/ui';
import { NumeroDecimal } from '../src/components/NumeroDecimal';
import { NumeroCompacto } from '../src/components/NumeroCompacto';
import { TecladoSeguro } from '../src/components/TecladoSeguro';
import { formatearFecha, hoyFechaInput } from '../src/lib/format';

type Preset = 'semana' | 'mes' | 'anio' | 'personalizado';

const PRESETS: { valor: Preset; etiqueta: string }[] = [
  { valor: 'semana', etiqueta: 'Esta semana' },
  { valor: 'mes', etiqueta: 'Este mes' },
  { valor: 'anio', etiqueta: 'Este año' },
  { valor: 'personalizado', etiqueta: 'Personalizado' },
];

function fechaValida(fecha: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return false;
  const valor = new Date(`${fecha}T12:00:00`);
  return !Number.isNaN(valor.getTime());
}

function inicioMes(): string {
  const hoy = new Date();
  return `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-01`;
}

export default function Ganancias() {
  const [preset, setPreset] = useState<Preset>('mes');
  const [desdeCustom, setDesdeCustom] = useState(inicioMes());
  const [hastaCustom, setHastaCustom] = useState(hoyFechaInput());
  const [reporte, setReporte] = useState<ReporteGanancias | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const rango: RangoExportacion | null = useMemo(() => {
    if (preset === 'semana') return rangoSemanaActual();
    if (preset === 'anio') return rangoAnioActual();
    if (preset === 'mes') return rangoMesActual();

    if (!fechaValida(desdeCustom) || !fechaValida(hastaCustom)) return null;
    if (desdeCustom > hastaCustom) return null;
    return rangoPersonalizado(desdeCustom, hastaCustom);
  }, [desdeCustom, hastaCustom, preset]);

  const cargar = useCallback(async () => {
    setError(null);
    if (!rango) {
      setReporte(null);
      setLoading(false);
      return;
    }

    try {
      const contexto = await requerirContexto();
      const datos = await reporteDeGanancias(contexto.negocio.id, rango);
      setReporte(datos);
    } catch (e: any) {
      setError(e?.message ?? 'No se pudo calcular el reporte de ganancias.');
    } finally {
      setLoading(false);
    }
  }, [rango]);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      cargar();
    }, [cargar])
  );

  const errorPersonalizado =
    preset === 'personalizado' && !rango
      ? 'Escribe fechas válidas en formato AAAA-MM-DD. La fecha inicial no puede ser posterior a la final.'
      : null;

  return (
    <TecladoSeguro>
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        <Text style={styles.title}>Ganancias del negocio</Text>
        <Text style={styles.subtitle}>
          Compara lo que vendiste, lo que te costó la mercancía, las pérdidas y los gastos del
          período.
        </Text>

        <View style={styles.chipsRow}>
          {PRESETS.map((opcion) => (
            <Chip
              key={opcion.valor}
              label={opcion.etiqueta}
              active={preset === opcion.valor}
              onPress={() => setPreset(opcion.valor)}
            />
          ))}
        </View>

        {preset === 'personalizado' ? (
          <Card style={styles.customCard}>
            <View style={styles.customRow}>
              <View style={{ flex: 1 }}>
                <Input
                  label="Desde"
                  value={desdeCustom}
                  onChangeText={setDesdeCustom}
                  placeholder="AAAA-MM-DD"
                  keyboardType="numbers-and-punctuation"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Input
                  label="Hasta"
                  value={hastaCustom}
                  onChangeText={setHastaCustom}
                  placeholder="AAAA-MM-DD"
                  keyboardType="numbers-and-punctuation"
                />
              </View>
            </View>
            {errorPersonalizado ? (
              <Text style={styles.error}>{errorPersonalizado}</Text>
            ) : (
              <Button label="Consultar" compact variant="outline" onPress={cargar} />
            )}
          </Card>
        ) : null}

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={COLORS.primary} />
            <Text style={styles.loadingText}>Calculando ganancias...</Text>
          </View>
        ) : !rango ? (
          <EmptyState
            icon="📅"
            title="Período inválido"
            message="Corrige las fechas para consultar el reporte."
          />
        ) : !reporte ? (
          <EmptyState
            icon="📊"
            title="Sin datos"
            message={error ?? 'No se pudo cargar el reporte en este período.'}
          />
        ) : (
          <>
            <View style={styles.hero}>
              <Text style={styles.heroLabel}>GANANCIA NETA DEL PERÍODO</Text>
              <NumeroCompacto
                valor={reporte.gananciaNetaUsd}
                decimales={2}
                prefijo="$"
                style={[
                  styles.heroValue,
                  { color: reporte.gananciaNetaUsd >= 0 ? '#FFFFFF' : '#FFD2CC' },
                ]}
                decimalStyle={{ color: 'rgba(255,255,255,0.55)' }}
              />
              <Text style={styles.heroSub}>
                {rango.etiqueta}: {formatearFecha(rango.desde ?? undefined)} a{' '}
                {formatearFecha(rango.hasta ?? undefined)}
              </Text>
              <Text style={styles.heroFormula}>Ganancia bruta − mermas − gastos operativos</Text>
            </View>

            <SectionTitle title="Ventas e inversión" />
            <Card style={styles.card}>
              <KeyValueRow
                label="Ventas del período"
                value={<NumeroDecimal valor={reporte.ventasUsd} decimales={2} prefijo="$" />}
                valueTone="success"
              />
              <KeyValueRow
                label="Inversión (costo FIFO de lo vendido)"
                value={<NumeroDecimal valor={reporte.costoVendidoUsd} decimales={2} prefijo="$" />}
                valueTone="danger"
              />
              <Text style={styles.note}>
                FIFO significa “primero en entrar, primero en salir”: el costo usa las compras más
                antiguas que todavía tenían existencia.
              </Text>
              <View style={styles.divider} />
              <KeyValueRow
                label="Ganancia bruta"
                value={<NumeroDecimal valor={reporte.gananciaBrutaUsd} decimales={2} prefijo="$" />}
                valueTone={reporte.gananciaBrutaUsd >= 0 ? 'success' : 'danger'}
              />
            </Card>

            <SectionTitle title="Pérdidas y gastos" />
            <Card style={styles.card}>
              <KeyValueRow
                label="Mermas (pérdidas de inventario)"
                value={<NumeroDecimal valor={reporte.mermasUsd} decimales={2} prefijo="-$" />}
                valueTone="danger"
              />
              <KeyValueRow
                label="Gastos operativos"
                value={
                  <NumeroDecimal valor={reporte.gastosOperativosUsd} decimales={2} prefijo="-$" />
                }
                valueTone="danger"
              />
              <KeyValueRow
                label="Gastos personales (retiros)"
                value={
                  <NumeroDecimal valor={reporte.gastosPersonalesUsd} decimales={2} prefijo="$" />
                }
                valueTone="muted"
              />
              <Text style={styles.note}>
                Los gastos personales se muestran como información, pero no se restan de la ganancia
                del negocio.
              </Text>
            </Card>

            <SectionTitle title="Resultado final" />
            <Card style={[styles.card, styles.finalCard]}>
              <KeyValueRow
                label="Ganancia neta"
                value={<NumeroDecimal valor={reporte.gananciaNetaUsd} decimales={2} prefijo="$" />}
                valueTone={reporte.gananciaNetaUsd >= 0 ? 'success' : 'danger'}
              />
            </Card>

            <SectionTitle title="Datos del período" />
            <Card style={styles.card}>
              <KeyValueRow
                label="Compras registradas"
                value={<NumeroDecimal valor={reporte.comprasUsd} decimales={2} prefijo="$" />}
                valueTone="muted"
              />
              <KeyValueRow label="Cantidad de ventas" value={`${reporte.cantidadVentas}`} />
              <KeyValueRow
                label="Ticket promedio (venta promedio)"
                value={
                  <NumeroDecimal valor={reporte.ticketPromedioUsd} decimales={2} prefijo="$" />
                }
              />
              <Text style={styles.note}>
                Ticket promedio = total vendido ÷ cantidad de facturas. Sirve para saber cuánto
                gasta en promedio cada cliente por venta.
              </Text>
            </Card>

            <Text style={styles.footnote}>
              La inversión se calcula con el costo FIFO de los productos vendidos. Las compras
              registradas se muestran aparte para no contarlas dos veces.
            </Text>
          </>
        )}

        {error ? <Text style={styles.error}>{error}</Text> : null}
        <View style={{ height: 30 }} />
      </ScrollView>
    </TecladoSeguro>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: 20, paddingBottom: 60 },
  title: { fontSize: 24, fontWeight: '800', color: COLORS.primary },
  subtitle: { fontSize: 13, color: COLORS.textSecondary, marginTop: 4, lineHeight: 19 },
  chipsRow: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 12 },
  customCard: { padding: 14, marginBottom: 4 },
  customRow: { flexDirection: 'row', gap: 10 },
  center: { paddingVertical: 40, alignItems: 'center' },
  loadingText: { marginTop: 10, color: COLORS.textSecondary },
  hero: {
    backgroundColor: COLORS.primaryDark,
    borderRadius: 20,
    padding: 20,
    marginTop: 14,
  },
  heroLabel: { fontSize: 10, fontWeight: '800', color: '#8FB8D4', letterSpacing: 1 },
  heroValue: { fontSize: 36, fontWeight: '800', marginVertical: 4 },
  heroSub: { fontSize: 11, color: '#B9D7EA' },
  heroFormula: { fontSize: 10, color: '#8FB8D4', marginTop: 4 },
  card: { padding: 14 },
  divider: { height: 1, backgroundColor: COLORS.border, marginVertical: 6 },
  finalCard: { borderColor: COLORS.primaryLight, borderWidth: 1.5 },
  note: { fontSize: 10, color: COLORS.textMuted, marginTop: 6, lineHeight: 15 },
  footnote: { fontSize: 11, color: COLORS.textMuted, marginTop: 14, lineHeight: 16 },
  error: { color: COLORS.danger, fontSize: 12, marginTop: 6 },
});
