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
import { useFocusEffect, useRouter } from 'expo-router';
import { listarComprasNegocio } from '../../src/services/compraService';
import { requerirContexto } from '../../src/services/contextoService';
import { exportarComprasExcel } from '../../src/services/excelService';
import { compartirReporteCuentasPorPagar } from '../../src/services/pdfReporteService';
import { ModalRangoExcel } from '../../src/components/ModalRangoExcel';
import { NumeroDecimal } from '../../src/components/NumeroDecimal';
import { SelectorPeriodo, useFiltroPeriodo } from '../../src/components/FiltroPeriodo';
import { ModalFiltrosLista } from '../../src/components/ModalFiltrosLista';
import { ListaPaginadaFooter } from '../../src/components/ListaPaginadaFooter';
import { useListaVisible } from '../../src/hooks/useListaVisible';
import {
  Badge,
  Button,
  Card,
  Chip,
  COLORS,
  EmptyState,
  Input,
  Select,
} from '../../src/components/ui';
import { formatearFecha, hoyFechaInput } from '../../src/lib/format';
import { fechaEnRango, type RangoExportacion } from '../../src/lib/rangoFechas';
import { etiquetaFormaPago } from '../../src/lib/pagos';
import type { CompraListado } from '../../src/db/repositories/compraRepo';

type Filtro = 'todas' | 'pendientes' | 'vencidas' | 'pagadas';

const FILTROS: { key: Filtro; label: string }[] = [
  { key: 'todas', label: 'Todas' },
  { key: 'pendientes', label: 'Pendientes' },
  { key: 'vencidas', label: 'Vencidas' },
  { key: 'pagadas', label: 'Pagadas' },
];

function diasDesde(fecha: string): number {
  const inicio = new Date(fecha).getTime();
  if (Number.isNaN(inicio)) return 0;
  return Math.max(0, Math.floor((Date.now() - inicio) / (1000 * 60 * 60 * 24)));
}

function semaforoCompra(compra: CompraListado): {
  label: string;
  tone: 'success' | 'warning' | 'danger';
  color: string;
} {
  if (compra.estadoVisual === 'pagada') {
    return { label: 'Pagada', tone: 'success', color: COLORS.secondary };
  }

  if (compra.estadoVisual === 'vencida' || diasDesde(compra.fecha) >= 30) {
    return { label: 'Vencida', tone: 'danger', color: COLORS.danger };
  }

  return {
    label: compra.metodoPago === 'credito' ? 'Fiada' : 'Pendiente',
    tone: 'warning',
    color: COLORS.accent,
  };
}

export default function Compras() {
  const router = useRouter();
  const [compras, setCompras] = useState<CompraListado[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<Filtro>('todas');
  const [busqueda, setBusqueda] = useState('');
  const [personaFiltro, setPersonaFiltro] = useState<number | null>(null);
  const [compartiendoExcel, setCompartiendoExcel] = useState(false);
  const [compartiendoPdf, setCompartiendoPdf] = useState(false);
  const [modalRango, setModalRango] = useState(false);
  const [modalFiltros, setModalFiltros] = useState(false);
  const [diaRapido, setDiaRapido] = useState('');
  const [tasaActual, setTasaActual] = useState(0);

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

  const cargar = useCallback(async () => {
    try {
      setError(null);
      const contexto = await requerirContexto();
      setTasaActual(Number(contexto.tasa?.tasaBsUsd) || 0);
      const data = await listarComprasNegocio(contexto.negocio.id, rango ?? undefined);
      setCompras(data);
    } catch (e: any) {
      setError(e?.message ?? 'No se pudieron cargar las compras.');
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

  const proveedores = useMemo(() => {
    const mapa = new Map<number, string>();
    for (const compra of compras) mapa.set(compra.personaId, compra.proveedor);
    return Array.from(mapa, ([value, label]) => ({ label, value })).sort((a, b) =>
      a.label.localeCompare(b.label, 'es')
    );
  }, [compras]);

  const filtradas = useMemo(() => {
    const texto = busqueda.trim().toLowerCase();
    return compras.filter((compra) => {
      if (!rango || !fechaEnRango(compra.fecha, rango)) return false;
      const semaforo = semaforoCompra(compra);
      if (filtro === 'pendientes' && semaforo.tone !== 'warning') return false;
      if (filtro === 'vencidas' && semaforo.tone !== 'danger') return false;
      if (filtro === 'pagadas' && semaforo.tone !== 'success') return false;
      if (personaFiltro && compra.personaId !== personaFiltro) return false;
      if (texto) {
        const textoCompra = `${compra.proveedor} ${
          compra.numeroFactura ?? `compra #${compra.id}`
        }`.toLowerCase();
        if (!textoCompra.includes(texto)) return false;
      }
      return true;
    });
  }, [busqueda, compras, filtro, personaFiltro, rango]);

  const cambiarDia = (valor: string) => {
    setDiaCustom(valor);
    setDiaRapido(valor);
    setPreset('dia');
  };

  const aplicarDiaRapido = (valor: string) => {
    setDiaRapido(valor);
    const limpio = valor.trim();
    if (
      /^\d{4}-\d{2}-\d{2}$/.test(limpio) &&
      !Number.isNaN(new Date(`${limpio}T12:00:00`).getTime())
    ) {
      setDiaCustom(limpio);
      setPreset('dia');
    }
  };

  const buscarHoy = () => {
    const hoy = hoyFechaInput();
    setDiaRapido(hoy);
    setDiaCustom(hoy);
    setPreset('dia');
  };

  const listaVisible = useListaVisible(filtradas, {
    resetKey: `${rango?.desde ?? ''}|${rango?.hasta ?? ''}|${busqueda}|${filtro}|${personaFiltro ?? ''}`,
  });

  const totalPorPagar = useMemo(
    () =>
      filtradas.reduce(
        (acc, compra) => (compra.estadoVisual === 'pagada' ? acc : acc + Math.max(0, compra.saldo)),
        0
      ),
    [filtradas]
  );

  const filtrosActivos = [
    preset !== 'todo',
    busqueda.trim() !== '',
    personaFiltro !== null,
    filtro !== 'todas',
  ].filter(Boolean).length;

  const resumenFiltros = `${rango?.etiqueta ?? 'Período inválido'} · ${
    FILTROS.find((item) => item.key === filtro)?.label ?? 'Todas'
  }`;

  const limpiarFiltros = () => {
    setFiltro('todas');
    setBusqueda('');
    setPersonaFiltro(null);
    setDiaRapido('');
    setPreset('mes');
  };

  const compartirExcel = async (rango: RangoExportacion) => {
    try {
      setCompartiendoExcel(true);
      const contexto = await requerirContexto();
      const incluidas = await listarComprasNegocio(contexto.negocio.id, rango);
      if (incluidas.length === 0) {
        Alert.alert('Sin datos', 'No hay compras en el rango seleccionado.');
        return;
      }
      await exportarComprasExcel(incluidas, contexto, rango);
    } catch (e: any) {
      Alert.alert('No se pudo compartir el Excel', e?.message ?? 'Inténtalo de nuevo.');
    } finally {
      setCompartiendoExcel(false);
    }
  };

  const compartirCuentasPorPagar = async () => {
    try {
      setCompartiendoPdf(true);
      const contexto = await requerirContexto();
      const todas = await listarComprasNegocio(contexto.negocio.id);
      await compartirReporteCuentasPorPagar(todas, contexto);
    } catch (e: any) {
      Alert.alert(
        'No se pudo compartir el reporte',
        e?.message ?? 'No hay compras pendientes por pagar.'
      );
    } finally {
      setCompartiendoPdf(false);
    }
  };

  if (loading && compras.length === 0) {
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
            <Text style={styles.title}>Facturas de compras</Text>
            <Text style={styles.subtitle}>
              Por pagar a proveedores:{' '}
              <NumeroDecimal valor={totalPorPagar} decimales={2} prefijo="$" />
            </Text>
            {tasaActual > 0 ? (
              <Text style={styles.subtitle}>
                ≈ <NumeroDecimal valor={totalPorPagar * tasaActual} decimales={2} prefijo="Bs. " />{' '}
                a la tasa de hoy
              </Text>
            ) : null}
          </View>
          <Button label="+ Compra" compact onPress={() => router.push('/compra/nueva')} />
        </View>

        <View style={styles.filterActions}>
          <Button
            label={filtrosActivos > 0 ? `Filtros (${filtrosActivos})` : 'Filtros'}
            variant="outline"
            compact
            onPress={() => setModalFiltros(true)}
            style={{ flex: 1 }}
          />
          <Button
            label="Compartir Excel"
            variant="outline"
            compact
            icon="📤"
            onPress={() => setModalRango(true)}
            loading={compartiendoExcel}
            style={{ flex: 1 }}
          />
        </View>
        <Text style={styles.filterSummary}>
          {resumenFiltros} · {filtradas.length} compras
        </Text>
        <View style={styles.quickRow}>
          <Input
            label="Buscar por N° de compra o proveedor"
            placeholder="C-00001 o nombre del proveedor..."
            value={busqueda}
            onChangeText={setBusqueda}
            containerStyle={styles.quickSearch}
          />
        </View>
        <View style={styles.quickRow}>
          <Input
            label="Buscar compras por día"
            placeholder="AAAA-MM-DD"
            value={diaRapido}
            onChangeText={aplicarDiaRapido}
            keyboardType="numbers-and-punctuation"
            containerStyle={styles.quickDay}
          />
          <Button
            label="Hoy"
            compact
            variant="outline"
            onPress={buscarHoy}
            style={styles.quickToday}
          />
        </View>
        <Button
          label="Compartir cuentas por pagar (PDF)"
          variant="outline"
          compact
          icon="📄"
          onPress={compartirCuentasPorPagar}
          loading={compartiendoPdf}
          style={{ marginTop: 10 }}
        />
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <FlatList
        data={listaVisible.recortados}
        keyExtractor={(item) => item.id.toString()}
        contentContainerStyle={styles.listContent}
        ListFooterComponent={
          <ListaPaginadaFooter
            mostrados={listaVisible.mostrados}
            total={listaVisible.total}
            onVerMas={listaVisible.mostrarMas}
            etiqueta="compras"
          />
        }
        initialNumToRender={12}
        maxToRenderPerBatch={12}
        windowSize={7}
        renderItem={({ item }) => {
          const semaforo = semaforoCompra(item);
          return (
            <Pressable
              onPress={() =>
                router.push({ pathname: '/factura/[id]', params: { id: String(item.id) } })
              }
            >
              <Card style={[styles.card, { borderLeftWidth: 4, borderLeftColor: semaforo.color }]}>
                <View style={styles.cardTop}>
                  <View style={{ flex: 1 }}>
                    <View style={styles.cardTitleRow}>
                      <View style={[styles.dot, { backgroundColor: semaforo.color }]} />
                      <Text style={styles.cardPerson} numberOfLines={1}>
                        {item.proveedor}
                      </Text>
                    </View>
                    <View style={styles.cardMetaRow}>
                      <Text style={styles.cardCode} numberOfLines={1}>
                        {item.numeroFactura || `Compra #${item.id}`}
                      </Text>
                      <Text style={styles.cardMeta} numberOfLines={1}>
                        {formatearFecha(item.fecha)} ·{' '}
                        {etiquetaFormaPago(item.metodoPago, item.estadoVisual)}
                      </Text>
                    </View>
                  </View>
                  <NumeroDecimal
                    valor={item.total}
                    decimales={2}
                    prefijo="$"
                    style={styles.cardTotal}
                  />
                </View>
                {item.fechaVencimiento && item.estadoVisual !== 'pagada' ? (
                  <Text style={styles.cardDue}>Vence: {formatearFecha(item.fechaVencimiento)}</Text>
                ) : null}
                <View style={styles.cardBottom}>
                  <Badge label={semaforo.label} tone={semaforo.tone} />
                  <Text style={styles.saldoText}>
                    Saldo:{' '}
                    <NumeroDecimal
                      valor={item.saldo}
                      decimales={2}
                      prefijo="$"
                      style={styles.saldoValue}
                    />
                  </Text>
                </View>
              </Card>
            </Pressable>
          );
        }}
        ListEmptyComponent={
          <EmptyState
            icon="📦"
            title={compras.length === 0 ? 'Aún no hay compras' : 'Sin resultados'}
            message={
              compras.length === 0
                ? 'Registra la mercancía que entra para calcular el stock y el costo FIFO.'
                : 'Prueba con otro filtro o término de búsqueda.'
            }
            actionLabel={compras.length === 0 ? 'Registrar compra' : undefined}
            onAction={compras.length === 0 ? () => router.push('/compra/nueva') : undefined}
          />
        }
      />

      <ModalFiltrosLista
        visible={modalFiltros}
        onClose={() => setModalFiltros(false)}
        onLimpiar={limpiarFiltros}
        activos={filtrosActivos}
      >
        <SelectorPeriodo
          preset={preset}
          onPreset={setPreset}
          dia={diaCustom}
          onDia={cambiarDia}
          desde={desdeCustom}
          onDesde={setDesdeCustom}
          hasta={hastaCustom}
          onHasta={setHastaCustom}
          rango={rango}
          resumen={`${filtradas.length} compras`}
        />
        <Input
          label="Buscar por compra o proveedor"
          placeholder="N° de compra o nombre del proveedor..."
          value={busqueda}
          onChangeText={setBusqueda}
        />
        <Select
          label="Proveedor"
          value={personaFiltro ?? 0}
          options={[{ label: 'Todos los proveedores', value: 0 }, ...proveedores]}
          onChange={(id) => setPersonaFiltro(id === 0 ? null : id)}
          searchable
        />
        <Text style={styles.modalSection}>Estado</Text>
        <View style={styles.modalChips}>
          {FILTROS.map((item) => (
            <Chip
              key={item.key}
              label={item.label}
              active={filtro === item.key}
              onPress={() => setFiltro(item.key)}
            />
          ))}
        </View>
      </ModalFiltrosLista>

      <ModalRangoExcel
        visible={modalRango}
        tipo="compras"
        onClose={() => setModalRango(false)}
        onConfirm={compartirExcel}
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
  title: { fontSize: 26, fontWeight: '800', color: COLORS.primary },
  subtitle: { fontSize: 13, color: COLORS.textSecondary, marginTop: 2 },
  filterActions: { flexDirection: 'row', gap: 10, marginTop: 12 },
  filterSummary: {
    fontSize: 11,
    color: COLORS.textSecondary,
    marginTop: 8,
    fontWeight: '600',
  },
  quickRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, marginTop: 8 },
  quickSearch: { flex: 1, marginBottom: 0 },
  quickDay: { flex: 1, marginBottom: 0 },
  quickToday: { marginBottom: 0 },
  modalSection: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 8,
    marginTop: 4,
  },
  modalChips: { flexDirection: 'row', flexWrap: 'wrap' },
  listContent: { padding: 16, paddingBottom: 100 },
  card: { padding: 14, marginBottom: 10 },
  cardTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  cardPerson: { flexShrink: 1, fontSize: 16, fontWeight: '800', color: COLORS.text },
  cardMetaRow: { flexDirection: 'row', alignItems: 'center', marginTop: 5, gap: 6 },
  cardCode: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.primary,
    backgroundColor: COLORS.infoBg,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
    overflow: 'hidden',
  },
  cardMeta: { flex: 1, fontSize: 12, color: COLORS.textSecondary },
  cardTotal: { fontSize: 16, fontWeight: '800', color: COLORS.primary },
  cardDue: { fontSize: 11, color: COLORS.textSecondary, marginTop: 6 },
  cardBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
  },
  saldoText: { fontSize: 12, color: COLORS.textSecondary },
  saldoValue: { fontWeight: '800', color: COLORS.text },
  error: { color: COLORS.danger, paddingHorizontal: 20, paddingTop: 10 },
});
