import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { listarFacturasVenta } from '../src/services/ventaService';
import { requerirContexto } from '../src/services/contextoService';
import { NumeroDecimal } from '../src/components/NumeroDecimal';
import { NumeroCompacto } from '../src/components/NumeroCompacto';
import { Button, Card, COLORS, SectionTitle } from '../src/components/ui';
import { SelectorPeriodo, useFiltroPeriodo } from '../src/components/FiltroPeriodo';
import { formatearFecha, formatearNumero } from '../src/lib/format';
import { diaLocal, fechaEnRango } from '../src/lib/rangoFechas';
import type { FacturaVentaListado } from '../src/db/repositories/ventaRepo';

interface DiaResumen {
  dia: string;
  facturas: number;
  facturado: number;
  ganancia: number;
  pagado: number;
  porCobrar: number;
  detalle: FacturaVentaListado[];
}

/** Cierre de ventas por varios días: total por día y suma del período. */
export default function Cierres() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [facturas, setFacturas] = useState<FacturaVentaListado[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [diaDetalle, setDiaDetalle] = useState<DiaResumen | null>(null);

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
      // Día local del movimiento (no el día UTC del ISO), igual que el filtro del listado.
      const dia = diaLocal(factura.fecha);
      if (!dia) continue;
      const actual = mapa.get(dia) ?? {
        dia,
        facturas: 0,
        facturado: 0,
        ganancia: 0,
        pagado: 0,
        porCobrar: 0,
        detalle: [],
      };
      actual.facturas += 1;
      actual.facturado += factura.total;
      actual.ganancia += factura.ganancia;
      actual.porCobrar += Math.max(0, factura.saldo);
      actual.pagado += Math.max(0, factura.total - factura.saldo);
      actual.detalle.push(factura);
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
    <>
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
          <NumeroCompacto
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
            <Pressable key={dia.dia} onPress={() => setDiaDetalle(dia)}>
              <Card style={styles.dayCard}>
                <View style={styles.dayTop}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.dayTitle}>{formatearFecha(dia.dia)}</Text>
                    <Text style={styles.dayMeta}>
                      {dia.facturas} {dia.facturas === 1 ? 'factura' : 'facturas'} · Toca para ver
                      el detalle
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
            </Pressable>
          ))
        )}
      </ScrollView>

      <Modal
        visible={diaDetalle !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setDiaDetalle(null)}
        statusBarTranslucent
      >
        <View style={styles.modalOverlay}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Cerrar"
            style={styles.modalBackdrop}
            onPress={() => setDiaDetalle(null)}
          />
          <View
            style={[styles.modalSheet, { paddingBottom: Math.max(18, insets.bottom + 12) }]}
            accessibilityViewIsModal
          >
            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalTitle}>
                  {diaDetalle ? formatearFecha(diaDetalle.dia) : ''}
                </Text>
                <Text style={styles.modalSubtitle}>
                  {diaDetalle?.facturas} {diaDetalle?.facturas === 1 ? 'factura' : 'facturas'} ·
                  Toca una para abrirla
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Cerrar"
                onPress={() => setDiaDetalle(null)}
                style={styles.modalClose}
                hitSlop={8}
              >
                <Text style={styles.modalCloseText}>✕</Text>
              </Pressable>
            </View>

            {diaDetalle ? (
              <>
                <View style={styles.modalSummary}>
                  <View style={styles.modalSummaryItem}>
                    <Text style={styles.modalSummaryLabel}>FACTURADO</Text>
                    <NumeroDecimal
                      valor={diaDetalle.facturado}
                      decimales={2}
                      prefijo="$"
                      style={styles.modalSummaryValue}
                    />
                  </View>
                  <View style={styles.modalSummaryItem}>
                    <Text style={styles.modalSummaryLabel}>GANANCIA</Text>
                    <NumeroDecimal
                      valor={diaDetalle.ganancia}
                      decimales={2}
                      prefijo="$"
                      style={[
                        styles.modalSummaryValue,
                        { color: diaDetalle.ganancia >= 0 ? COLORS.secondary : COLORS.danger },
                      ]}
                    />
                  </View>
                  <View style={styles.modalSummaryItem}>
                    <Text style={styles.modalSummaryLabel}>PAGADO</Text>
                    <NumeroDecimal
                      valor={diaDetalle.pagado}
                      decimales={2}
                      prefijo="$"
                      style={styles.modalSummaryValue}
                    />
                  </View>
                  <View style={styles.modalSummaryItem}>
                    <Text style={styles.modalSummaryLabel}>POR COBRAR</Text>
                    <NumeroDecimal
                      valor={diaDetalle.porCobrar}
                      decimales={2}
                      prefijo="$"
                      style={[styles.modalSummaryValue, { color: COLORS.accent }]}
                    />
                  </View>
                </View>

                <ScrollView
                  style={styles.modalList}
                  contentContainerStyle={styles.modalListContent}
                  showsVerticalScrollIndicator={false}
                >
                  {diaDetalle.detalle.map((factura) => (
                    <Pressable
                      key={factura.id}
                      onPress={() => {
                        setDiaDetalle(null);
                        router.push({
                          pathname: '/factura/[id]',
                          params: { id: String(factura.id) },
                        });
                      }}
                    >
                      <View style={styles.invoiceRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.invoiceName} numberOfLines={1}>
                            {factura.numeroFactura || `Factura #${factura.id}`}
                          </Text>
                          <Text style={styles.invoiceMeta} numberOfLines={1}>
                            {factura.cliente} · {formatearFecha(factura.fecha)}
                          </Text>
                        </View>
                        <View style={{ alignItems: 'flex-end' }}>
                          <Text style={styles.invoiceTotal}>
                            ${formatearNumero(factura.total, 2)}
                          </Text>
                          <Text
                            style={[
                              styles.invoiceStatus,
                              {
                                color: factura.saldo > 0.0001 ? COLORS.accent : COLORS.secondary,
                              },
                            ]}
                          >
                            {factura.saldo > 0.0001
                              ? `Debe $${formatearNumero(factura.saldo, 2)}`
                              : 'Pagada'}
                          </Text>
                        </View>
                      </View>
                    </Pressable>
                  ))}
                </ScrollView>
              </>
            ) : null}

            <Button
              label="Cerrar"
              variant="outline"
              onPress={() => setDiaDetalle(null)}
              style={{ marginTop: 10 }}
            />
          </View>
        </View>
      </Modal>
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
  heroValue: { fontSize: 32, fontWeight: '800', marginVertical: 4, color: '#FFFFFF' },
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
  modalOverlay: { flex: 1, justifyContent: 'flex-end' },
  modalBackdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  modalSheet: {
    backgroundColor: COLORS.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 18,
    maxHeight: '88%',
  },
  modalHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 10 },
  modalTitle: { fontSize: 21, fontWeight: '800', color: COLORS.primary },
  modalSubtitle: { fontSize: 12, color: COLORS.textSecondary, marginTop: 3 },
  modalClose: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCloseText: { fontSize: 14, fontWeight: '700', color: COLORS.textSecondary },
  modalSummary: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  modalSummaryItem: {
    flexBasis: '47%',
    flexGrow: 1,
    backgroundColor: COLORS.bg,
    borderRadius: 10,
    padding: 10,
  },
  modalSummaryLabel: {
    fontSize: 8,
    fontWeight: '800',
    color: COLORS.textMuted,
    letterSpacing: 0.5,
  },
  modalSummaryValue: { fontSize: 16, fontWeight: '800', color: COLORS.primary, marginTop: 2 },
  modalList: { flexShrink: 1 },
  modalListContent: { paddingBottom: 4 },
  invoiceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  invoiceName: { fontSize: 14, fontWeight: '800', color: COLORS.text },
  invoiceMeta: { fontSize: 11, color: COLORS.textSecondary, marginTop: 2 },
  invoiceTotal: { fontSize: 14, fontWeight: '800', color: COLORS.primary },
  invoiceStatus: { fontSize: 10.5, fontWeight: '700', marginTop: 2 },
});
