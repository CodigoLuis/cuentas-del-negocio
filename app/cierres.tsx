import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { listarFacturasVenta } from '../src/services/ventaService';
import { requerirContexto } from '../src/services/contextoService';
import { NumeroDecimal } from '../src/components/NumeroDecimal';
import { Card, COLORS, SectionTitle } from '../src/components/ui';
import { SelectorPeriodo, useFiltroPeriodo } from '../src/components/FiltroPeriodo';
import { formatearFecha } from '../src/lib/format';
import { fechaEnRango } from '../src/lib/rangoFechas';
import type { FacturaVentaListado } from '../src/db/repositories/ventaRepo';

interface DiaResumen {
  dia: string;
  facturas: number;
  facturado: number;
  ganancia: number;
  pagado: number;
  porCobrar: number;
}

/** Cierre de ventas por varios días: total por día y suma del período. */
export default function Cierres() {
  const [facturas, setFacturas] = useState<FacturaVentaListado[]>([]);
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
      setFacturas(await listarFacturasVenta(contexto.negocio.id, rango ?? undefined));
    } catch (e: any) {
      setError(e?.message ?? 'No se pudieron cargar las facturas.');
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

  const dias = useMemo(() => {
    const mapa = new Map<string, DiaResumen>();
    for (const factura of facturas) {
      if (!rango || !fechaEnRango(factura.fecha, rango)) continue;
      const dia = factura.fecha.slice(0, 10);
      const actual = mapa.get(dia) ?? {
        dia,
        facturas: 0,
        facturado: 0,
        ganancia: 0,
        pagado: 0,
        porCobrar: 0,
      };
      actual.facturas += 1;
      actual.facturado += factura.total;
      actual.ganancia += factura.ganancia;
      actual.porCobrar += Math.max(0, factura.saldo);
      actual.pagado += Math.max(0, factura.total - factura.saldo);
      mapa.set(dia, actual);
    }
    return Array.from(mapa.values()).sort((a, b) => b.dia.localeCompare(a.dia));
  }, [facturas, rango]);

  const totales = useMemo(
    () => ({
      facturas: dias.reduce((acc, dia) => acc + dia.facturas, 0),
      facturado: dias.reduce((acc, dia) => acc + dia.facturado, 0),
      ganancia: dias.reduce((acc, dia) => acc + dia.ganancia, 0),
      pagado: dias.reduce((acc, dia) => acc + dia.pagado, 0),
      porCobrar: dias.reduce((acc, dia) => acc + dia.porCobrar, 0),
    }),
    [dias]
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
        <Text style={styles.title}>Cierre por fechas</Text>
        <Text style={styles.subtitle}>
          Ventas por día y suma del período. Podés elegir una semana, un mes o un rango propio.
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
          resumen={`${dias.length} días`}
        />
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </Card>

      <Card style={styles.hero}>
        <Text style={styles.heroLabel}>TOTAL DEL PERÍODO</Text>
        <NumeroDecimal
          valor={totales.facturado}
          decimales={2}
          prefijo="$"
          style={styles.heroValue}
          decimalStyle={{ color: 'rgba(255,255,255,0.55)' }}
        />
        <View style={styles.heroGrid}>
          <View style={styles.heroItem}>
            <Text style={styles.heroItemLabel}>GANANCIA</Text>
            <NumeroDecimal
              valor={totales.ganancia}
              decimales={2}
              prefijo="$"
              style={styles.heroItemValue}
            />
          </View>
          <View style={styles.heroItem}>
            <Text style={styles.heroItemLabel}>PAGADO</Text>
            <NumeroDecimal
              valor={totales.pagado}
              decimales={2}
              prefijo="$"
              style={styles.heroItemValue}
            />
          </View>
          <View style={styles.heroItem}>
            <Text style={styles.heroItemLabel}>POR COBRAR</Text>
            <NumeroDecimal
              valor={totales.porCobrar}
              decimales={2}
              prefijo="$"
              style={styles.heroItemValue}
            />
          </View>
        </View>
        <Text style={styles.heroSub}>
          {totales.facturas} facturas en {dias.length} días
        </Text>
      </Card>

      <SectionTitle title="Días" />
      {dias.length === 0 ? (
        <Text style={styles.empty}>No hay facturas en el período elegido.</Text>
      ) : (
        dias.map((dia) => (
          <Card key={dia.dia} style={styles.dayCard}>
            <View style={styles.dayTop}>
              <View style={{ flex: 1 }}>
                <Text style={styles.dayTitle}>{formatearFecha(dia.dia)}</Text>
                <Text style={styles.dayMeta}>
                  {dia.facturas} {dia.facturas === 1 ? 'factura' : 'facturas'}
                </Text>
              </View>
              <NumeroDecimal
                valor={dia.facturado}
                decimales={2}
                prefijo="$"
                style={styles.dayTotal}
              />
            </View>
            <View style={styles.dayGrid}>
              <View style={styles.dayItem}>
                <Text style={styles.dayLabel}>GANANCIA</Text>
                <NumeroDecimal
                  valor={dia.ganancia}
                  decimales={2}
                  prefijo="$"
                  style={[
                    styles.dayValue,
                    { color: dia.ganancia >= 0 ? COLORS.secondary : COLORS.danger },
                  ]}
                />
              </View>
              <View style={styles.dayItem}>
                <Text style={styles.dayLabel}>PAGADO</Text>
                <NumeroDecimal
                  valor={dia.pagado}
                  decimales={2}
                  prefijo="$"
                  style={styles.dayValue}
                />
              </View>
              <View style={styles.dayItem}>
                <Text style={styles.dayLabel}>POR COBRAR</Text>
                <NumeroDecimal
                  valor={dia.porCobrar}
                  decimales={2}
                  prefijo="$"
                  style={[styles.dayValue, { color: COLORS.accent }]}
                />
              </View>
            </View>
          </Card>
        ))
      )}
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
  heroValue: { fontSize: 32, fontWeight: '800', marginVertical: 4 },
  heroGrid: { flexDirection: 'row', gap: 12, marginTop: 6 },
  heroItem: { flex: 1 },
  heroItemLabel: { fontSize: 8, fontWeight: '800', color: '#8FB8D4', letterSpacing: 0.5 },
  heroItemValue: { fontSize: 14, fontWeight: '800', color: '#FFFFFF', marginTop: 2 },
  heroSub: { fontSize: 10, color: '#B9D7EA', marginTop: 8 },
  dayCard: { padding: 14, marginBottom: 8 },
  dayTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  dayTitle: { fontSize: 15, fontWeight: '800', color: COLORS.text },
  dayMeta: { fontSize: 11, color: COLORS.textSecondary, marginTop: 2 },
  dayTotal: { fontSize: 16, fontWeight: '800', color: COLORS.primary },
  dayGrid: { flexDirection: 'row', gap: 8, marginTop: 10 },
  dayItem: { flex: 1, backgroundColor: COLORS.bg, borderRadius: 8, padding: 8 },
  dayLabel: { fontSize: 7.5, fontWeight: '800', color: COLORS.textMuted, letterSpacing: 0.5 },
  dayValue: { fontSize: 12, fontWeight: '800', color: COLORS.text, marginTop: 2 },
  empty: { fontSize: 13, color: COLORS.textMuted, fontStyle: 'italic', padding: 10 },
});
