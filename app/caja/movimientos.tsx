import { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { requerirContexto } from '../../src/services/contextoService';
import { anularConversionMoneda } from '../../src/services/anulacionService';
import {
  esEntrada,
  listarMovimientosFiltrados,
  obtenerBolsillos,
  resumenOrigenDinero,
  totalesMovimientosPeriodo,
  type Bolsillos,
  type OrigenDineroFila,
  type TotalesMovimientoCaja,
} from '../../src/db/repositories/cajaRepo';
import {
  Badge,
  Button,
  Card,
  Chip,
  COLORS,
  EmptyState,
  Input,
  PocketCard,
  SectionTitle,
} from '../../src/components/ui';
import { etiquetaBolsillo, formatearFechaHora, hoyFechaInput } from '../../src/lib/format';
import { etiquetaMovimiento, facturaDeMovimiento } from '../../src/lib/movimientosCaja';
import { NumeroDecimal } from '../../src/components/NumeroDecimal';
import { NumeroCompacto } from '../../src/components/NumeroCompacto';
import { TecladoSeguro } from '../../src/components/TecladoSeguro';
import { ResumenOrigenDinero } from '../../src/components/ResumenOrigenDinero';
import {
  rangoAnioActual,
  rangoMesActual,
  rangoPersonalizado,
  rangoSemanaActual,
  rangoTrimestreActual,
  type RangoExportacion,
} from '../../src/lib/rangoFechas';

type Filtro = 'todos' | 'ingresos' | 'egresos';
type Preset = 'semana' | 'mes' | 'trimestre' | 'anio' | 'todo' | 'personalizado';

const PRESETS: { valor: Preset; etiqueta: string }[] = [
  { valor: 'semana', etiqueta: 'Semana' },
  { valor: 'mes', etiqueta: 'Mes' },
  { valor: 'trimestre', etiqueta: 'Trimestre' },
  { valor: 'anio', etiqueta: 'Año' },
  { valor: 'todo', etiqueta: 'Todo' },
  { valor: 'personalizado', etiqueta: 'Personalizado' },
];

const LIMITE_INICIAL = 100;

function fechaValida(fecha: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return false;
  return !Number.isNaN(new Date(`${fecha}T12:00:00`).getTime());
}

function primerDiaMes(): string {
  const hoy = new Date();
  return `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-01`;
}

export default function MovimientosCaja() {
  const router = useRouter();
  const [bolsillos, setBolsillos] = useState<Bolsillos>({
    divisasUsd: 0,
    bancoVes: 0,
    efectivoVes: 0,
  });
  const [movimientos, setMovimientos] = useState<
    Awaited<ReturnType<typeof listarMovimientosFiltrados>>
  >([]);
  const [totalesPeriodo, setTotalesPeriodo] = useState<TotalesMovimientoCaja>({
    entradasUsd: 0,
    salidasUsd: 0,
    cantidad: 0,
  });
  const [resumen, setResumen] = useState<OrigenDineroFila[]>([]);
  const [vista, setVista] = useState<'resumen' | 'movimientos'>('movimientos');
  const [tasa, setTasa] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<Filtro>('todos');
  const [preset, setPreset] = useState<Preset>('mes');
  const [desdeCustom, setDesdeCustom] = useState(primerDiaMes());
  const [hastaCustom, setHastaCustom] = useState(hoyFechaInput());
  const [limite, setLimite] = useState(LIMITE_INICIAL);
  const solicitudRef = useRef(0);
  const [anulandoConversion, setAnulandoConversion] = useState<number | null>(null);

  const rango: RangoExportacion | null = useMemo(() => {
    if (preset === 'semana') return rangoSemanaActual();
    if (preset === 'trimestre') return rangoTrimestreActual();
    if (preset === 'anio') return rangoAnioActual();
    if (preset === 'todo') return { desde: null, hasta: null, etiqueta: 'Todo el historial' };
    if (preset === 'mes') return rangoMesActual();

    if (!fechaValida(desdeCustom) || !fechaValida(hastaCustom)) return null;
    if (desdeCustom > hastaCustom) return null;
    return rangoPersonalizado(desdeCustom, hastaCustom);
  }, [desdeCustom, hastaCustom, preset]);

  const cargar = useCallback(async () => {
    const solicitud = solicitudRef.current + 1;
    solicitudRef.current = solicitud;
    setLoading(true);
    setError(null);

    if (!rango) {
      setMovimientos([]);
      setResumen([]);
      setTotalesPeriodo({ entradasUsd: 0, salidasUsd: 0, cantidad: 0 });
      setLoading(false);
      return;
    }

    try {
      const contexto = await requerirContexto();
      const [saldos, movs, origen, totales] = await Promise.all([
        obtenerBolsillos(contexto.negocio.id),
        listarMovimientosFiltrados(contexto.negocio.id, {
          desde: rango.desde,
          hasta: rango.hasta,
          limite,
        }),
        resumenOrigenDinero(contexto.negocio.id, rango.desde, rango.hasta),
        totalesMovimientosPeriodo(contexto.negocio.id, rango.desde, rango.hasta),
      ]);
      if (solicitud !== solicitudRef.current) return;
      setBolsillos(saldos);
      setMovimientos(movs);
      setResumen(origen);
      setTotalesPeriodo(totales);
      setTasa(Number(contexto.tasa?.tasaBsUsd) || 0);
    } catch (e: any) {
      if (solicitud !== solicitudRef.current) return;
      setError(e?.message ?? 'No se pudo cargar la caja.');
    } finally {
      if (solicitud === solicitudRef.current) setLoading(false);
    }
  }, [limite, rango]);

  useFocusEffect(
    useCallback(() => {
      cargar();
    }, [cargar])
  );

  const cambiarPreset = (nuevo: Preset) => {
    setPreset(nuevo);
    setLimite(LIMITE_INICIAL);
  };

  const cambiarDesde = (valor: string) => {
    setDesdeCustom(valor);
    setLimite(LIMITE_INICIAL);
  };

  const cambiarHasta = (valor: string) => {
    setHastaCustom(valor);
    setLimite(LIMITE_INICIAL);
  };

  const ejecutarAnulacionConversion = async (conversionId: number) => {
    try {
      setAnulandoConversion(conversionId);
      const contexto = await requerirContexto();
      await anularConversionMoneda(contexto.negocio.id, conversionId);
      await cargar();
      Alert.alert('Cambio anulado', 'Los movimientos de caja fueron compensados correctamente.');
    } catch (e: any) {
      Alert.alert('No se pudo anular', e?.message ?? 'Inténtalo de nuevo.');
    } finally {
      setAnulandoConversion(null);
    }
  };

  const confirmarAnulacionConversion = (conversionId: number) => {
    Alert.alert(
      'Anular cambio de moneda',
      'Se compensarán los movimientos de entrada y salida en caja.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Continuar',
          style: 'destructive',
          onPress: () => {
            Alert.alert(
              'Confirmación final',
              '¿Confirmas que deseas anular este cambio?',
              [
                { text: 'No, volver', style: 'cancel' },
                {
                  text: 'Sí, anular',
                  style: 'destructive',
                  onPress: () => {
                    void ejecutarAnulacionConversion(conversionId);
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
    () =>
      movimientos.filter((movimiento) => {
        if (filtro === 'ingresos') return esEntrada(movimiento.tipo);
        if (filtro === 'egresos') return !esEntrada(movimiento.tipo);
        return true;
      }),
    [filtro, movimientos]
  );

  const patrimonio = useMemo(
    () =>
      bolsillos.divisasUsd + (tasa > 0 ? (bolsillos.bancoVes + bolsillos.efectivoVes) / tasa : 0),
    [bolsillos, tasa]
  );

  // Los totales de entradas y salidas se calculan sobre todo el período,
  // no solo sobre la página de movimientos cargada en pantalla.
  const totalEntradas = totalesPeriodo.entradasUsd;
  const totalSalidas = totalesPeriodo.salidasUsd;

  if (loading && movimientos.length === 0) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  return (
    <TecladoSeguro>
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        <Card style={styles.hero}>
          <Text style={styles.heroLabel}>PATRIMONIO EN CAJA</Text>
          <NumeroCompacto
            valor={patrimonio}
            decimales={2}
            prefijo="$"
            style={styles.heroValue}
            decimalStyle={styles.heroDecimal}
          />
          <NumeroDecimal
            valor={tasa}
            decimales={4}
            prefijo="Tasa Bs. "
            sufijo=" / $"
            style={styles.heroHint}
            decimalStyle={styles.heroDecimal}
          />
        </Card>

        <SectionTitle title="Bolsillos" />
        <View style={styles.pocketsRow}>
          <PocketCard
            icon="💵"
            label="Dólares"
            amount={
              <NumeroDecimal
                valor={bolsillos.divisasUsd}
                decimales={2}
                prefijo="$"
                decimalStyle={{ color: 'rgba(255,255,255,0.55)' }}
              />
            }
            detail="Divisas"
            highlight
          />
          <PocketCard
            icon="🏦"
            label="Banco Bs"
            amount={<NumeroDecimal valor={bolsillos.bancoVes} decimales={2} prefijo="Bs. " />}
            detail={
              <NumeroDecimal
                valor={tasa > 0 ? bolsillos.bancoVes / tasa : 0}
                decimales={2}
                prefijo="≈ $"
              />
            }
          />
          <PocketCard
            icon="💵"
            label="Efectivo Bs"
            amount={<NumeroDecimal valor={bolsillos.efectivoVes} decimales={2} prefijo="Bs. " />}
            detail={
              <NumeroDecimal
                valor={tasa > 0 ? bolsillos.efectivoVes / tasa : 0}
                decimales={2}
                prefijo="≈ $"
              />
            }
          />
        </View>

        <View style={styles.actionsRow}>
          <Button
            label="Ingreso"
            compact
            onPress={() => router.push('/caja/ingreso')}
            style={{ flex: 1 }}
          />
          <Button
            label="Convertir"
            variant="outline"
            compact
            onPress={() => router.push('/conversion/nueva')}
            style={{ flex: 1 }}
          />
          <Button
            label="Gasto"
            variant="secondary"
            compact
            onPress={() => router.push('/gasto/nuevo?tipo=operativo')}
            style={{ flex: 1 }}
          />
        </View>

        <SectionTitle title="Período" />
        <View style={styles.chipsRow}>
          {PRESETS.map((opcion) => (
            <Chip
              key={opcion.valor}
              label={opcion.etiqueta}
              active={preset === opcion.valor}
              onPress={() => cambiarPreset(opcion.valor)}
            />
          ))}
        </View>

        {preset === 'personalizado' ? (
          <Card style={styles.rangeCard}>
            <View style={styles.rangeRow}>
              <Input
                label="Desde"
                value={desdeCustom}
                onChangeText={cambiarDesde}
                placeholder="AAAA-MM-DD"
                keyboardType="numbers-and-punctuation"
                containerStyle={{ flex: 1, marginBottom: 0 }}
              />
              <Input
                label="Hasta"
                value={hastaCustom}
                onChangeText={cambiarHasta}
                placeholder="AAAA-MM-DD"
                keyboardType="numbers-and-punctuation"
                containerStyle={{ flex: 1, marginBottom: 0 }}
              />
            </View>
            {!rango ? (
              <Text style={styles.error}>
                Escribe fechas válidas en formato AAAA-MM-DD. La fecha inicial no puede ser
                posterior a la final.
              </Text>
            ) : null}
          </Card>
        ) : null}

        <View style={styles.tabsRow}>
          <Chip label="Resumen" active={vista === 'resumen'} onPress={() => setVista('resumen')} />
          <Chip
            label="Movimientos"
            active={vista === 'movimientos'}
            onPress={() => setVista('movimientos')}
          />
        </View>

        {error ? <Text style={styles.error}>{error}</Text> : null}

        {vista === 'resumen' ? (
          <ResumenOrigenDinero filas={resumen} />
        ) : (
          <>
            <Text style={styles.rangeLabel}>
              {rango ? `${rango.etiqueta} · ${filtrados.length} movimientos` : 'Período inválido'}
              {loading ? ' · Actualizando...' : ''}
            </Text>

            <SectionTitle title="Movimientos" />
            <View style={styles.chipsRow}>
              {(['todos', 'ingresos', 'egresos'] as Filtro[]).map((item) => (
                <Chip
                  key={item}
                  label={item.charAt(0).toUpperCase() + item.slice(1)}
                  active={filtro === item}
                  onPress={() => setFiltro(item)}
                />
              ))}
            </View>

            <View style={styles.totalsRow}>
              <Card style={styles.totalCard}>
                <Text style={styles.totalLabel}>ENTRADAS</Text>
                <NumeroDecimal
                  valor={totalEntradas}
                  decimales={2}
                  prefijo="+$"
                  style={[styles.totalValue, { color: COLORS.secondary }]}
                />
              </Card>
              <Card style={styles.totalCard}>
                <Text style={styles.totalLabel}>SALIDAS</Text>
                <NumeroDecimal
                  valor={totalSalidas}
                  decimales={2}
                  prefijo="-$"
                  style={[styles.totalValue, { color: COLORS.danger }]}
                />
              </Card>
            </View>
            <Text style={styles.totalsHint}>
              Totales de todo el período · {totalesPeriodo.cantidad} movimientos
            </Text>

            {filtrados.length === 0 ? (
              <EmptyState
                icon="💰"
                title="Sin movimientos"
                message="No hay ingresos, gastos, compras o conversiones en este período."
              />
            ) : (
              filtrados.map((movimiento) => {
                const entrada = esEntrada(movimiento.tipo);
                const moneda = movimiento.moneda === 'USD' ? '$' : 'Bs. ';
                const factura = facturaDeMovimiento(movimiento);
                return (
                  <Card key={movimiento.id} style={styles.movementCard}>
                    <View style={styles.movementTop}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.movementTitle}>{etiquetaMovimiento(movimiento)}</Text>
                        <Text style={styles.movementSubtitle}>
                          {etiquetaBolsillo(movimiento.ubicacion)} ·{' '}
                          {formatearFechaHora(movimiento.fecha)}
                        </Text>
                        {factura ? (
                          <Pressable
                            onPress={() =>
                              router.push({
                                pathname: '/factura/[id]',
                                params: { id: String(factura.id) },
                              })
                            }
                            accessibilityRole="button"
                            accessibilityLabel={`Ver ${factura.etiqueta}`}
                            style={styles.facturaLink}
                          >
                            <Text style={styles.facturaLinkText}>
                              {factura.etiqueta}
                              {movimiento.personaNombre ? ` · ${movimiento.personaNombre}` : ''} ›
                            </Text>
                          </Pressable>
                        ) : null}
                        {movimiento.nota ? (
                          <Text style={styles.movementNote}>{movimiento.nota}</Text>
                        ) : null}
                      </View>
                      <NumeroDecimal
                        valor={movimiento.monto}
                        decimales={2}
                        prefijo={`${entrada ? '+' : '-'}${moneda}`}
                        style={[
                          styles.movementAmount,
                          { color: entrada ? COLORS.secondary : COLORS.danger },
                        ]}
                      />
                    </View>
                    <View style={styles.movementBottom}>
                      <Badge
                        label={entrada ? 'Entrada' : 'Salida'}
                        tone={entrada ? 'success' : 'danger'}
                      />
                      <View style={styles.movementBottomRight}>
                        {movimiento.referenciaTipo === 'conversion' && movimiento.referenciaId ? (
                          <Pressable
                            onPress={() =>
                              confirmarAnulacionConversion(movimiento.referenciaId as number)
                            }
                            disabled={anulandoConversion === movimiento.referenciaId}
                            accessibilityRole="button"
                          >
                            <Text style={styles.anularConversionText}>
                              {anulandoConversion === movimiento.referenciaId
                                ? 'Anulando...'
                                : 'Anular cambio'}
                            </Text>
                          </Pressable>
                        ) : null}
                        <NumeroDecimal
                          valor={Number(movimiento.montoUsdEquivalente) || 0}
                          decimales={2}
                          prefijo="≈ $"
                          style={styles.movementUsd}
                        />
                      </View>
                    </View>
                  </Card>
                );
              })
            )}
            {movimientos.length >= limite ? (
              <Button
                label="Ver más movimientos"
                variant="outline"
                compact
                onPress={() => setLimite((actual) => actual + LIMITE_INICIAL)}
                style={{ marginTop: 8 }}
              />
            ) : null}
          </>
        )}
        <View style={{ height: 40 }} />
      </ScrollView>
    </TecladoSeguro>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: 20, paddingBottom: 60 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.bg },
  hero: { padding: 20, backgroundColor: COLORS.primaryDark },
  heroLabel: { fontSize: 10, fontWeight: '800', color: '#8FB8D4', letterSpacing: 1 },
  heroValue: { fontSize: 34, fontWeight: '800', color: '#FFFFFF', marginVertical: 4 },
  heroHint: { fontSize: 11, color: '#B9D7EA' },
  heroDecimal: { color: 'rgba(255,255,255,0.55)' },
  pocketsRow: { flexDirection: 'row', gap: 8 },
  actionsRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
  chipsRow: { flexDirection: 'row', flexWrap: 'wrap' },
  tabsRow: { flexDirection: 'row', gap: 8, marginTop: 12, marginBottom: 4 },
  rangeCard: { padding: 14, marginBottom: 8 },
  rangeRow: { flexDirection: 'row', gap: 10 },
  rangeLabel: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
    marginBottom: 4,
    fontWeight: '600',
  },
  totalsRow: { flexDirection: 'row', gap: 10 },
  totalCard: { flex: 1, padding: 12 },
  totalLabel: { fontSize: 9, fontWeight: '800', color: COLORS.textMuted, letterSpacing: 0.8 },
  totalValue: { fontSize: 18, fontWeight: '800', marginTop: 4 },
  totalsHint: {
    fontSize: 10.5,
    color: COLORS.textMuted,
    marginBottom: 12,
    marginTop: -4,
  },
  facturaLink: {
    alignSelf: 'flex-start',
    marginTop: 4,
    backgroundColor: COLORS.infoBg,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  facturaLinkText: { fontSize: 10.5, fontWeight: '800', color: COLORS.primary },
  movementCard: { padding: 14, marginBottom: 10 },
  movementTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  movementTitle: { fontSize: 14, fontWeight: '800', color: COLORS.text },
  movementSubtitle: { fontSize: 11, color: COLORS.textSecondary, marginTop: 3 },
  movementNote: { fontSize: 11, color: COLORS.textMuted, marginTop: 3, fontStyle: 'italic' },
  movementAmount: { fontSize: 15, fontWeight: '800' },
  movementBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  movementUsd: { fontSize: 11, color: COLORS.textMuted },
  movementBottomRight: { alignItems: 'flex-end', gap: 3 },
  anularConversionText: { fontSize: 10, color: COLORS.danger, fontWeight: '800' },
  error: { color: COLORS.danger, marginBottom: 10 },
});
