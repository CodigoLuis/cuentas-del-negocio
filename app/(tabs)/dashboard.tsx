import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter, type Href } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import { useDashboard } from '../../src/hooks/useDashboard';
import { useAppStore } from '../../src/store/useAppStore';
import { ModalTasaGlobal } from '../../src/components/ModalTasaGlobal';
import { NumeroDecimal } from '../../src/components/NumeroDecimal';
import {
  Badge,
  Button,
  Card,
  COLORS,
  EmptyState,
  KeyValueRow,
  SectionTitle,
} from '../../src/components/ui';
import { etiquetaBolsillo, formatearFecha, formatearFechaHora } from '../../src/lib/format';
import { esEntrada, type MovimientoCajaDetallado } from '../../src/db/repositories/cajaRepo';
import { etiquetaMovimiento, facturaDeMovimiento } from '../../src/lib/movimientosCaja';

const TASA_PROMPT_KEY = 'tasa_prompt_fecha';
const VENTANA_RECORDATORIO_TASA_MS = 24 * 60 * 60 * 1000;

function fechaRecordatorioMs(valor: string | null): number | null {
  if (!valor) return null;
  const numero = Number(valor);
  if (Number.isFinite(numero) && numero > 0) return numero;
  const fecha = new Date(valor);
  return Number.isNaN(fecha.getTime()) ? null : fecha.getTime();
}

function BolsilloRow({
  icon,
  label,
  amount,
  detail,
  background,
  onPress,
}: {
  icon: string;
  label: string;
  amount: ReactNode;
  detail?: ReactNode;
  background: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.pocketRow, pressed && { opacity: 0.75 }]}
    >
      <View style={[styles.pocketIconBox, { backgroundColor: background }]}>
        <Text style={styles.pocketIcon}>{icon}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.pocketLabel}>{label}</Text>
        {detail ? <Text style={styles.pocketDetail}>{detail}</Text> : null}
      </View>
      <Text style={styles.pocketAmount}>{amount}</Text>
    </Pressable>
  );
}

function MovimientoRow({
  movimiento,
  ultimo,
}: {
  movimiento: MovimientoCajaDetallado;
  ultimo: boolean;
}) {
  const router = useRouter();
  const entrada = esEntrada(movimiento.tipo);
  const moneda = movimiento.moneda === 'USD' ? '$' : 'Bs. ';
  const factura = facturaDeMovimiento(movimiento);

  return (
    <Pressable
      disabled={!factura}
      accessibilityRole={factura ? 'button' : undefined}
      accessibilityLabel={factura ? `Ver ${factura.etiqueta}` : undefined}
      onPress={() => {
        if (factura) {
          router.push({ pathname: '/factura/[id]', params: { id: String(factura.id) } });
        }
      }}
      style={[styles.movementRow, !ultimo && styles.movementRowBorder]}
    >
      <View
        style={[
          styles.movementDot,
          { backgroundColor: entrada ? COLORS.secondary : COLORS.danger },
        ]}
      />
      <View style={{ flex: 1 }}>
        <Text style={styles.movementTitle}>{etiquetaMovimiento(movimiento)}</Text>
        <Text style={styles.movementSubtitle}>
          {etiquetaBolsillo(movimiento.ubicacion)} · {formatearFechaHora(movimiento.fecha)}
        </Text>
        {factura ? (
          <Text style={styles.movementFactura}>
            {factura.etiqueta}
            {movimiento.personaNombre ? ` · ${movimiento.personaNombre}` : ''} ›
          </Text>
        ) : null}
      </View>
      <View style={{ alignItems: 'flex-end', maxWidth: '45%' }}>
        <NumeroDecimal
          valor={movimiento.monto}
          decimales={2}
          prefijo={`${entrada ? '+' : '-'}${moneda}`}
          style={[styles.movementAmount, { color: entrada ? COLORS.secondary : COLORS.danger }]}
        />
        {movimiento.moneda !== 'USD' ? (
          <NumeroDecimal
            valor={Number(movimiento.montoUsdEquivalente) || 0}
            decimales={2}
            prefijo="≈ $"
            style={styles.movementUsd}
          />
        ) : null}
      </View>
    </Pressable>
  );
}

export default function Dashboard() {
  const router = useRouter();
  const { data, loading, error, recargar } = useDashboard();
  const setContexto = useAppStore((state) => state.setContexto);
  const desbloqueado = useAppStore((state) => state.desbloqueado);
  const [modalTasa, setModalTasa] = useState(false);
  const revisandoTasa = useRef(false);

  useEffect(() => {
    if (!data) return;
    setContexto({
      negocioId: data.negocio.id,
      nombreNegocio: data.negocio.nombreComercial,
      tasaActual: data.tasa,
      tasaId: null,
    });
  }, [data, setContexto]);

  useEffect(() => {
    if (!desbloqueado) {
      revisandoTasa.current = false;
      return;
    }
    if (!data || revisandoTasa.current) return;
    revisandoTasa.current = true;
    let activo = true;

    (async () => {
      try {
        const ahora = Date.now();
        const fechaTasaMs = data.tasaFecha ? new Date(data.tasaFecha).getTime() : 0;
        if (
          Number.isFinite(fechaTasaMs) &&
          fechaTasaMs > 0 &&
          ahora - fechaTasaMs < VENTANA_RECORDATORIO_TASA_MS
        ) {
          return;
        }

        const recordatorio = await SecureStore.getItemAsync(TASA_PROMPT_KEY);
        if (!activo) return;

        const recordatorioMs = fechaRecordatorioMs(recordatorio);
        if (recordatorioMs && ahora - recordatorioMs < VENTANA_RECORDATORIO_TASA_MS) return;

        await SecureStore.setItemAsync(TASA_PROMPT_KEY, String(ahora));
        if (activo) setModalTasa(true);
      } catch (e) {
        console.warn('No se pudo verificar el recordatorio de tasa:', e);
        if (activo) setModalTasa(true);
      }
    })();

    return () => {
      activo = false;
    };
  }, [data, desbloqueado]);

  if (loading && !data) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.loadingText}>Cargando datos...</Text>
      </View>
    );
  }

  if (!data) {
    return (
      <View style={styles.center}>
        <EmptyState
          icon="🏪"
          title="No hay negocio configurado"
          message="Completa la configuración inicial para empezar a llevar las cuentas."
          actionLabel="Configurar ahora"
          onAction={() => router.replace('/onboarding')}
        />
      </View>
    );
  }

  const { bolsillos, tasa } = data;
  const vesEnUsd = tasa > 0 ? (bolsillos.bancoVes + bolsillos.efectivoVes) / tasa : 0;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={loading} onRefresh={recargar} tintColor={COLORS.primary} />
      }
    >
      <View style={styles.header}>
        <View>
          <Text style={styles.headerSub}>Bienvenido a</Text>
          <Text style={styles.headerTitle}>{data.negocio.nombreComercial}</Text>
        </View>
        <Badge label="Local" tone="success" />
      </View>

      <Pressable onPress={() => setModalTasa(true)} style={styles.rateBanner}>
        <View style={{ flex: 1 }}>
          <Text style={styles.rateLabel}>TASA DEL DÍA</Text>
          <NumeroDecimal
            valor={tasa}
            decimales={4}
            prefijo="Bs. "
            sufijo=" / $"
            style={styles.rateValue}
          />
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={styles.rateDate}>
            {data.tasaFecha ? formatearFecha(data.tasaFecha) : 'Sin fecha'}
          </Text>
          <Text style={styles.rateAction}>Actualizar ›</Text>
        </View>
      </Pressable>

      {error ? <Text style={styles.errorText}>{error}</Text> : null}

      <View style={styles.heroCard}>
        <Text style={styles.heroLabel}>DINERO DISPONIBLE EN CAJA</Text>
        <NumeroDecimal
          valor={data.patrimonioUsd}
          decimales={4}
          prefijo="$"
          style={styles.heroValue}
          decimalStyle={styles.heroDecimal}
        />
        <NumeroDecimal
          valor={tasa > 0 ? data.patrimonioUsd * tasa : 0}
          decimales={4}
          prefijo="≈ Bs. "
          style={styles.heroBs}
          decimalStyle={styles.heroDecimal}
        />
        <Text style={styles.heroSub}>Dólares + bolívares convertidos a la tasa vigente</Text>
      </View>

      <SectionTitle
        title="Bolsillos"
        actionLabel="Ver caja"
        onAction={() => router.push('/caja/movimientos')}
      />

      <BolsilloRow
        icon="💵"
        label="Dólares"
        amount={<NumeroDecimal valor={bolsillos.divisasUsd} decimales={2} prefijo="$" />}
        detail="Divisas"
        background={COLORS.successBg}
        onPress={() => router.push('/caja/movimientos')}
      />
      <BolsilloRow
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
        background={COLORS.infoBg}
        onPress={() => router.push('/caja/movimientos')}
      />
      <BolsilloRow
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
        background={COLORS.warningBg}
        onPress={() => router.push('/caja/movimientos')}
      />
      <Text style={styles.pocketsHint}>
        Total en bolívares:{' '}
        <NumeroDecimal
          valor={bolsillos.bancoVes + bolsillos.efectivoVes}
          decimales={2}
          prefijo="Bs. "
        />{' '}
        · <NumeroDecimal valor={vesEnUsd} decimales={2} prefijo="≈ $" />
      </Text>

      <SectionTitle
        title="Últimos movimientos"
        actionLabel="Ver todos"
        onAction={() => router.push('/caja/movimientos')}
      />
      {data.movimientosRecientes.length === 0 ? (
        <Text style={styles.emptyText}>
          Todavía no hay movimientos. Los cobros, compras y gastos aparecerán aquí.
        </Text>
      ) : (
        <Card style={styles.movementsCard}>
          {data.movimientosRecientes.map((movimiento, indice) => (
            <MovimientoRow
              key={movimiento.id}
              movimiento={movimiento}
              ultimo={indice === data.movimientosRecientes.length - 1}
            />
          ))}
        </Card>
      )}

      {data.facturasVencidas > 0 || data.productosSinStock > 0 ? (
        <>
          <SectionTitle title="Alertas" />
          <Card style={styles.alertCard}>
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

      <SectionTitle title="Análisis del negocio" />
      <Card style={styles.analysisCard}>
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
        <Button
          label="Ver análisis completo"
          variant="outline"
          compact
          onPress={() => router.push('/analisis' as Href)}
          style={{ marginTop: 10 }}
        />
      </Card>

      <View style={styles.footerActions}>
        <Button
          label="Registrar ingreso de dinero"
          variant="secondary"
          onPress={() => router.push('/caja/ingreso')}
        />
        <Button
          label="Registrar gasto operativo"
          variant="outline"
          onPress={() => router.push('/gasto/nuevo?tipo=operativo')}
          style={{ marginTop: 10 }}
        />
      </View>

      <ModalTasaGlobal
        visible={modalTasa}
        onClose={() => setModalTasa(false)}
        onUpdated={() => recargar()}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { paddingHorizontal: 20, paddingBottom: 40 },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.bg,
    padding: 24,
  },
  loadingText: { marginTop: 10, color: COLORS.textSecondary },
  header: {
    paddingTop: 20,
    paddingBottom: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  headerSub: { fontSize: 13, color: COLORS.textSecondary, fontWeight: '600' },
  headerTitle: { fontSize: 24, fontWeight: '800', color: COLORS.primary },
  rateBanner: {
    marginBottom: 14,
    backgroundColor: COLORS.infoBg,
    borderRadius: 12,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#D6E6F2',
  },
  rateLabel: { fontSize: 10, fontWeight: '800', color: COLORS.primaryLight, letterSpacing: 0.8 },
  rateValue: { fontSize: 18, fontWeight: '800', color: COLORS.primary, marginTop: 2 },
  rateDate: { fontSize: 11, color: COLORS.textSecondary },
  rateAction: { fontSize: 12, fontWeight: '700', color: COLORS.primaryLight, marginTop: 4 },
  errorText: { color: COLORS.danger, marginBottom: 10, fontSize: 13 },
  heroCard: {
    backgroundColor: COLORS.primaryDark,
    borderRadius: 20,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 18,
    elevation: 8,
  },
  heroLabel: { color: '#8FB8D4', fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  heroValue: { color: '#FFFFFF', fontSize: 38, fontWeight: '800', marginVertical: 6 },
  heroDecimal: { color: 'rgba(255,255,255,0.55)' },
  heroBs: { color: '#D6E6F2', fontSize: 16, fontWeight: '700', marginBottom: 4 },
  heroSub: { color: '#B9D7EA', fontSize: 11 },
  pocketRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 12,
    marginBottom: 8,
  },
  pocketIconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pocketIcon: { fontSize: 20 },
  pocketLabel: { fontSize: 14, fontWeight: '800', color: COLORS.text },
  pocketDetail: { fontSize: 11, color: COLORS.textSecondary, marginTop: 2 },
  pocketAmount: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.primary,
    textAlign: 'right',
    flexShrink: 1,
  },
  pocketsHint: {
    fontSize: 11,
    color: COLORS.textSecondary,
    marginTop: 2,
    marginBottom: 4,
  },
  movementsCard: { padding: 0, overflow: 'hidden' },
  movementRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 14,
  },
  movementRowBorder: { borderBottomWidth: 1, borderBottomColor: COLORS.border },
  movementDot: { width: 8, height: 8, borderRadius: 4, marginTop: 5 },
  movementTitle: { fontSize: 13, fontWeight: '800', color: COLORS.text },
  movementSubtitle: { fontSize: 11, color: COLORS.textSecondary, marginTop: 3 },
  movementFactura: { fontSize: 10.5, fontWeight: '700', color: COLORS.primaryLight, marginTop: 2 },
  movementAmount: { fontSize: 13, fontWeight: '800', textAlign: 'right' },
  movementUsd: { fontSize: 10, color: COLORS.textMuted, marginTop: 2 },
  emptyText: { fontSize: 13, color: COLORS.textMuted, fontStyle: 'italic' },
  alertCard: { padding: 14 },
  analysisCard: { padding: 14 },
  footerActions: { marginTop: 20 },
});
