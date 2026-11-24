import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { carteraPorFecha, type CarteraPersona } from '../src/db/repositories/carteraRepo';
import { requerirContexto } from '../src/services/contextoService';
import { NumeroDecimal } from '../src/components/NumeroDecimal';
import { Badge, Button, Card, COLORS, EmptyState, Input, SectionTitle } from '../src/components/ui';
import { formatearFecha, hoyFechaInput, parsearFechaInput } from '../src/lib/format';

/** Deudores de las facturas emitidas en una fecha concreta. */
export default function Cartera() {
  const router = useRouter();
  const [fecha, setFecha] = useState(hoyFechaInput());
  const [personas, setPersonas] = useState<CarteraPersona[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    setError(null);
    if (!parsearFechaInput(fecha)) {
      setError('Usa una fecha válida en formato AAAA-MM-DD.');
      setLoading(false);
      return;
    }

    try {
      const contexto = await requerirContexto();
      setPersonas(await carteraPorFecha(contexto.negocio.id, fecha));
    } catch (e: any) {
      setError(e?.message ?? 'No se pudo cargar la cartera.');
    } finally {
      setLoading(false);
    }
  }, [fecha]);

  useFocusEffect(
    useCallback(() => {
      void cargar();
    }, [cargar])
  );

  const totales = useMemo(
    () => ({
      totalUsd: personas.reduce((acc, persona) => acc + persona.totalUsd, 0),
      pagadoUsd: personas.reduce((acc, persona) => acc + persona.pagadoUsd, 0),
      pagadoBs: personas.reduce((acc, persona) => acc + persona.pagadoBs, 0),
      saldoUsd: personas.reduce((acc, persona) => acc + persona.saldoUsd, 0),
      facturas: personas.reduce((acc, persona) => acc + persona.facturas.length, 0),
    }),
    [personas]
  );

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Card style={styles.introCard}>
        <Text style={styles.title}>Cartera por fecha</Text>
        <Text style={styles.subtitle}>
          Facturas emitidas ese día, agrupadas por persona, con lo pagado en dólares y bolívares.
        </Text>
        <Input
          label="Fecha de las facturas"
          value={fecha}
          onChangeText={setFecha}
          placeholder="AAAA-MM-DD"
          keyboardType="numbers-and-punctuation"
        />
        <Button
          label="Consultar"
          onPress={() => {
            setLoading(true);
            void cargar();
          }}
          loading={loading}
        />
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </Card>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      ) : personas.length === 0 ? (
        <EmptyState
          icon="👥"
          title="Sin facturas ese día"
          message="No hay facturas de venta emitidas en la fecha elegida."
        />
      ) : (
        <>
          <Card style={styles.summaryCard}>
            <Text style={styles.summaryLabel}>RESUMEN DEL DÍA</Text>
            <Text style={styles.summaryDate}>{formatearFecha(fecha)}</Text>
            <View style={styles.summaryGrid}>
              <View style={styles.summaryItem}>
                <Text style={styles.summaryItemLabel}>PERSONAS</Text>
                <Text style={styles.summaryItemValue}>{personas.length}</Text>
              </View>
              <View style={styles.summaryItem}>
                <Text style={styles.summaryItemLabel}>FACTURAS</Text>
                <Text style={styles.summaryItemValue}>{totales.facturas}</Text>
              </View>
              <View style={styles.summaryItem}>
                <Text style={styles.summaryItemLabel}>FACTURADO</Text>
                <NumeroDecimal
                  valor={totales.totalUsd}
                  decimales={2}
                  prefijo="$"
                  style={styles.summaryItemValue}
                />
              </View>
              <View style={styles.summaryItem}>
                <Text style={styles.summaryItemLabel}>POR COBRAR</Text>
                <NumeroDecimal
                  valor={totales.saldoUsd}
                  decimales={2}
                  prefijo="$"
                  style={[styles.summaryItemValue, { color: COLORS.accent }]}
                />
              </View>
            </View>
            <View style={styles.summaryPaid}>
              <Text style={styles.summaryPaidText}>
                Pagado: <NumeroDecimal valor={totales.pagadoUsd} decimales={2} prefijo="$" />
              </Text>
              {totales.pagadoBs > 0.0001 ? (
                <Text style={styles.summaryPaidText}>
                  En bolívares: Bs. {totales.pagadoBs.toFixed(2)}
                </Text>
              ) : null}
            </View>
          </Card>

          <SectionTitle title="Personas" />
          {personas.map((persona) => (
            <Pressable
              key={persona.personaId}
              onPress={() =>
                router.push({
                  pathname: '/cliente/[id]',
                  params: { id: String(persona.personaId) },
                })
              }
            >
              <Card style={styles.personCard}>
                <View style={styles.personTop}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.personName}>{persona.persona}</Text>
                    <Text style={styles.personMeta}>
                      {persona.facturas.length}{' '}
                      {persona.facturas.length === 1 ? 'factura' : 'facturas'}
                    </Text>
                  </View>
                  <Badge
                    label={persona.saldoUsd > 0.0001 ? 'Debe' : 'Al día'}
                    tone={persona.saldoUsd > 0.0001 ? 'warning' : 'success'}
                  />
                </View>

                <View style={styles.personTotals}>
                  <View style={styles.personTotal}>
                    <Text style={styles.personTotalLabel}>TOTAL</Text>
                    <NumeroDecimal
                      valor={persona.totalUsd}
                      decimales={2}
                      prefijo="$"
                      style={styles.personTotalValue}
                    />
                  </View>
                  <View style={styles.personTotal}>
                    <Text style={styles.personTotalLabel}>PAGADO</Text>
                    <NumeroDecimal
                      valor={persona.pagadoUsd}
                      decimales={2}
                      prefijo="$"
                      style={[styles.personTotalValue, { color: COLORS.secondary }]}
                    />
                  </View>
                  <View style={styles.personTotal}>
                    <Text style={styles.personTotalLabel}>SALDO</Text>
                    <NumeroDecimal
                      valor={persona.saldoUsd}
                      decimales={2}
                      prefijo="$"
                      style={[styles.personTotalValue, { color: COLORS.accent }]}
                    />
                  </View>
                </View>

                {persona.pagadoBs > 0.0001 ? (
                  <Text style={styles.personBs}>
                    Pagado en bolívares: Bs. {persona.pagadoBs.toFixed(2)}
                  </Text>
                ) : null}

                <View style={styles.invoiceList}>
                  {persona.facturas.map((factura) => (
                    <View key={factura.id} style={styles.invoiceRow}>
                      <Text style={styles.invoiceName} numberOfLines={1}>
                        {factura.numeroFactura || `Factura #${factura.id}`}
                      </Text>
                      <NumeroDecimal
                        valor={factura.saldoUsd}
                        decimales={2}
                        prefijo="$"
                        style={[
                          styles.invoiceSaldo,
                          {
                            color: factura.saldoUsd > 0.0001 ? COLORS.accent : COLORS.secondary,
                          },
                        ]}
                      />
                    </View>
                  ))}
                </View>
              </Card>
            </Pressable>
          ))}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: 16, paddingBottom: 100 },
  introCard: { padding: 16, marginBottom: 12 },
  title: { fontSize: 24, fontWeight: '800', color: COLORS.primary },
  subtitle: {
    fontSize: 12,
    color: COLORS.textSecondary,
    lineHeight: 18,
    marginTop: 4,
    marginBottom: 12,
  },
  error: { color: COLORS.danger, fontSize: 12, marginTop: 8 },
  center: { padding: 30, alignItems: 'center' },
  summaryCard: { padding: 16, marginBottom: 12 },
  summaryLabel: { fontSize: 9, fontWeight: '800', letterSpacing: 1, color: COLORS.textMuted },
  summaryDate: { fontSize: 16, fontWeight: '800', color: COLORS.primary, marginTop: 2 },
  summaryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 12,
  },
  summaryItem: {
    flexBasis: '46%',
    flexGrow: 1,
    backgroundColor: COLORS.bg,
    borderRadius: 10,
    padding: 10,
  },
  summaryItemLabel: { fontSize: 8, fontWeight: '800', color: COLORS.textMuted, letterSpacing: 0.5 },
  summaryItemValue: { fontSize: 17, fontWeight: '800', color: COLORS.primary, marginTop: 2 },
  summaryPaid: { marginTop: 10, gap: 2 },
  summaryPaidText: { fontSize: 11, color: COLORS.textSecondary },
  personCard: { padding: 14, marginBottom: 10 },
  personTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  personName: { fontSize: 16, fontWeight: '800', color: COLORS.text },
  personMeta: { fontSize: 11, color: COLORS.textSecondary, marginTop: 2 },
  personTotals: { flexDirection: 'row', gap: 8, marginTop: 10 },
  personTotal: {
    flex: 1,
    backgroundColor: COLORS.bg,
    borderRadius: 8,
    padding: 8,
  },
  personTotalLabel: {
    fontSize: 7.5,
    fontWeight: '800',
    color: COLORS.textMuted,
    letterSpacing: 0.5,
  },
  personTotalValue: { fontSize: 13, fontWeight: '800', color: COLORS.text, marginTop: 2 },
  personBs: { fontSize: 10.5, color: COLORS.textSecondary, marginTop: 6 },
  invoiceList: { marginTop: 10, borderTopWidth: 1, borderTopColor: COLORS.border, paddingTop: 8 },
  invoiceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 3,
  },
  invoiceName: { flex: 1, fontSize: 11, color: COLORS.textSecondary },
  invoiceSaldo: { fontSize: 12, fontWeight: '800' },
});
