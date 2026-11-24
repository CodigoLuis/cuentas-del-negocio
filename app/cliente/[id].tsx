import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import {
  facturasDePersona,
  personaPorId,
  saldosDePersona,
} from '../../src/services/personaService';

import {
  Badge,
  Button,
  Card,
  Chip,
  COLORS,
  Divider,
  EmptyState,
  KeyValueRow,
  SectionTitle,
} from '../../src/components/ui';
import { NumeroDecimal } from '../../src/components/NumeroDecimal';
import { ModalEstadoCuenta } from '../../src/components/ModalEstadoCuenta';
import { esVencida, formatearFecha } from '../../src/lib/format';
import { etiquetaFormaPago } from '../../src/lib/pagos';
import type { Persona } from '../../src/db/repositories/personaRepo';

interface FacturaPersona {
  id: number;
  numeroFactura: string | null;
  tipo: string;
  fechaEmision: string;
  fechaVencimiento: string | null;
  totalUsd: number;
  estado: string;
  metodoPago: string | null;
  saldoUsd: number;
  costoUsd: number;
}

type FiltroFacturas = 'todas' | 'ventas' | 'compras';

const FILTROS_FACTURAS: { key: FiltroFacturas; label: string }[] = [
  { key: 'todas', label: 'Todas' },
  { key: 'ventas', label: 'Ventas' },
  { key: 'compras', label: 'Compras' },
];

function tipoPersona(persona: Persona): { label: string; tone: 'info' | 'neutral' } {
  if (persona.esCliente && persona.esProveedor) {
    return { label: 'Cliente y proveedor', tone: 'info' };
  }
  if (persona.esCliente) return { label: 'Cliente', tone: 'info' };
  if (persona.esProveedor) return { label: 'Proveedor', tone: 'neutral' };
  if (persona.esDueno) return { label: 'Dueño', tone: 'neutral' };
  return { label: 'Persona', tone: 'neutral' };
}

function estadoPersona(
  pendientes: number,
  vencidas: number
): { label: string; tone: 'success' | 'warning' | 'danger'; color: string } {
  if (pendientes === 0) {
    return { label: 'Al día', tone: 'success', color: COLORS.secondary };
  }
  if (pendientes === 1 && vencidas === 0) {
    return { label: '1 pendiente', tone: 'warning', color: COLORS.accent };
  }
  if (pendientes === 1) {
    return { label: '1 vencida', tone: 'danger', color: COLORS.danger };
  }
  return { label: `${pendientes} pendientes`, tone: 'danger', color: COLORS.danger };
}

function estadoFactura(factura: FacturaPersona): {
  label: string;
  tone: 'success' | 'warning' | 'danger';
  color: string;
} {
  if (factura.estado === 'pagada' || factura.saldoUsd <= 0.0001) {
    return { label: 'Pagada', tone: 'success', color: COLORS.secondary };
  }
  if (esVencida(factura.fechaVencimiento)) {
    return { label: 'Vencida', tone: 'danger', color: COLORS.danger };
  }
  return { label: 'Pendiente', tone: 'warning', color: COLORS.accent };
}

function LineaResumen({
  titulo,
  pagadas,
  pendientes,
  vencidas,
}: {
  titulo: string;
  pagadas: number;
  pendientes: number;
  vencidas: number;
}) {
  return (
    <View style={styles.resumenLine}>
      <Text style={styles.resumenLabel}>{titulo}</Text>
      <View style={styles.resumenValues}>
        <View style={styles.resumenItem}>
          <View style={[styles.resumenDot, { backgroundColor: COLORS.secondary }]} />
          <Text style={styles.resumenText}>{pagadas} pagadas</Text>
        </View>
        <View style={styles.resumenItem}>
          <View style={[styles.resumenDot, { backgroundColor: COLORS.accent }]} />
          <Text style={styles.resumenText}>{pendientes} pendientes</Text>
        </View>
        {vencidas > 0 ? (
          <View style={styles.resumenItem}>
            <View style={[styles.resumenDot, { backgroundColor: COLORS.danger }]} />
            <Text style={[styles.resumenText, { color: COLORS.danger }]}>{vencidas} vencidas</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

export default function DetallePersona() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const personaId = Number(id);

  const [persona, setPersona] = useState<Persona | null>(null);
  const [saldos, setSaldos] = useState({ saldoPorCobrar: 0, saldoPorPagar: 0 });
  const [facturas, setFacturas] = useState<FacturaPersona[]>([]);
  const [loading, setLoading] = useState(true);
  const [filtroFacturas, setFiltroFacturas] = useState<FiltroFacturas>('todas');
  const [modalEstado, setModalEstado] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const personaData = await personaPorId(personaId);
      setPersona(personaData);

      if (!personaData || personaData.esDueno) {
        setSaldos({ saldoPorCobrar: 0, saldoPorPagar: 0 });
        setFacturas([]);
        return;
      }

      const [saldosData, facturasData] = await Promise.all([
        saldosDePersona(personaId),
        facturasDePersona(personaId),
      ]);
      setSaldos(saldosData);
      setFacturas(
        facturasData.map((fila) => ({
          ...fila,
          totalUsd: Number(fila.totalUsd) || 0,
          saldoUsd: Number(fila.saldoUsd) || 0,
          costoUsd: Number(fila.costoUsd) || 0,
        }))
      );
    } catch (e: any) {
      Alert.alert('Error', e?.message ?? 'No se pudo cargar la cuenta.');
    } finally {
      setLoading(false);
    }
  }, [personaId]);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      cargar();
    }, [cargar])
  );

  const resumen = useMemo(() => {
    let ventasPagadas = 0;
    let ventasPendientes = 0;
    let ventasVencidas = 0;
    let comprasPagadas = 0;
    let comprasPendientes = 0;
    let comprasVencidas = 0;
    let gananciaVentas = 0;
    let pagadoCompras = 0;

    for (const factura of facturas) {
      const pagada = factura.estado === 'pagada' || factura.saldoUsd <= 0.0001;
      const vencida = !pagada && esVencida(factura.fechaVencimiento);
      const esVenta = factura.tipo === 'venta';

      if (esVenta) {
        const total = factura.totalUsd;
        const pagado = Math.min(total, Math.max(0, total - factura.saldoUsd));
        const gananciaFactura = total - factura.costoUsd;
        gananciaVentas += total > 0.0001 ? gananciaFactura * (pagado / total) : 0;
      } else {
        pagadoCompras += Math.max(0, factura.totalUsd - factura.saldoUsd);
      }

      if (pagada) {
        if (esVenta) ventasPagadas += 1;
        else comprasPagadas += 1;
      } else {
        if (esVenta) {
          ventasPendientes += 1;
          if (vencida) ventasVencidas += 1;
        } else {
          comprasPendientes += 1;
          if (vencida) comprasVencidas += 1;
        }
      }
    }

    return {
      ventasPagadas,
      ventasPendientes,
      ventasVencidas,
      comprasPagadas,
      comprasPendientes,
      comprasVencidas,
      totalVentas: ventasPagadas + ventasPendientes,
      totalCompras: comprasPagadas + comprasPendientes,
      totalPendientes: ventasPendientes + comprasPendientes,
      totalVencidas: ventasVencidas + comprasVencidas,
      gananciaVentas,
      pagadoCompras,
    };
  }, [facturas]);

  const facturasFiltradas = useMemo(() => {
    if (filtroFacturas === 'ventas') return facturas.filter((item) => item.tipo === 'venta');
    if (filtroFacturas === 'compras') return facturas.filter((item) => item.tipo === 'compra');
    return facturas;
  }, [facturas, filtroFacturas]);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  if (!persona) {
    return (
      <View style={styles.center}>
        <EmptyState
          icon="👤"
          title="Persona no encontrada"
          message="El registro no existe o fue eliminado."
          actionLabel="Volver"
          onAction={() => router.back()}
        />
      </View>
    );
  }

  const tipo = tipoPersona(persona);
  const estado = estadoPersona(resumen.totalPendientes, resumen.totalVencidas);
  const esDueno = persona.esDueno;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Card
        style={[
          styles.headerCard,
          { borderLeftWidth: 4, borderLeftColor: esDueno ? COLORS.accent : estado.color },
        ]}
      >
        <View style={styles.headerTop}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>{persona.nombre}</Text>
            <Text style={styles.subtitle}>{persona.documentoId || 'Sin cédula/RIF'}</Text>
          </View>
          <View style={styles.badges}>
            <Badge label={tipo.label} tone={tipo.tone} />
            {!esDueno ? <Badge label={estado.label} tone={estado.tone} /> : null}
          </View>
        </View>

        <Divider />

        <KeyValueRow label="Teléfono" value={persona.telefono || '—'} />
        <KeyValueRow label="Email" value={persona.email || '—'} />
        <KeyValueRow label="Dirección" value={persona.direccion || '—'} />
        <KeyValueRow label="Registrado" value={formatearFecha(persona.creadoEn)} />
      </Card>

      {!esDueno ? (
        <Button
          label="Compartir estado de cuenta"
          variant="outline"
          onPress={() => setModalEstado(true)}
          style={{ marginBottom: 12 }}
        />
      ) : null}

      {!esDueno ? (
        <View style={styles.saldosGrid}>
          {persona.esCliente ? (
            <>
              <Card style={styles.saldoCard}>
                <Text style={styles.saldoLabel}>POR COBRAR</Text>
                <NumeroDecimal
                  valor={saldos.saldoPorCobrar}
                  decimales={2}
                  prefijo="$"
                  style={[
                    styles.saldoValue,
                    { color: saldos.saldoPorCobrar > 0 ? COLORS.secondary : COLORS.textMuted },
                  ]}
                />
              </Card>
              <Card style={styles.saldoCard}>
                <Text style={styles.saldoLabel}>GANANCIA COBRADA</Text>
                <NumeroDecimal
                  valor={resumen.gananciaVentas}
                  decimales={2}
                  prefijo="$"
                  style={[
                    styles.saldoValue,
                    {
                      color: resumen.gananciaVentas >= 0 ? COLORS.secondary : COLORS.danger,
                    },
                  ]}
                />
              </Card>
            </>
          ) : null}
          {persona.esProveedor ? (
            <>
              <Card style={styles.saldoCard}>
                <Text style={styles.saldoLabel}>POR PAGAR</Text>
                <NumeroDecimal
                  valor={saldos.saldoPorPagar}
                  decimales={2}
                  prefijo="$"
                  style={[
                    styles.saldoValue,
                    { color: saldos.saldoPorPagar > 0 ? COLORS.danger : COLORS.textMuted },
                  ]}
                />
              </Card>
              <Card style={styles.saldoCard}>
                <Text style={styles.saldoLabel}>PAGADO A PROVEEDOR</Text>
                <NumeroDecimal
                  valor={resumen.pagadoCompras}
                  decimales={2}
                  prefijo="$"
                  style={[styles.saldoValue, { color: COLORS.primary }]}
                />
              </Card>
            </>
          ) : null}
        </View>
      ) : null}

      {persona.esCliente && !esDueno ? (
        <Text style={styles.saldosHint}>
          La ganancia cobrada se reconoce sobre lo que ya pagó el cliente.
        </Text>
      ) : null}

      <View style={styles.actionsRow}>
        <Button
          label="Editar"
          variant="outline"
          compact
          onPress={() =>
            router.push({ pathname: '/cliente/nuevo', params: { id: String(persona.id) } })
          }
          style={{ flex: 1 }}
        />
        {persona.esCliente ? (
          <Button
            label="Vender"
            compact
            onPress={() => router.push('/venta/nueva')}
            style={{ flex: 1 }}
          />
        ) : null}
        {persona.esProveedor ? (
          <Button
            label="Comprar"
            variant="secondary"
            compact
            onPress={() => router.push('/compra/nueva')}
            style={{ flex: 1 }}
          />
        ) : null}
      </View>

      {!esDueno ? (
        <>
          <SectionTitle title="Resumen de facturas" />
          <Card style={styles.resumenCard}>
            {resumen.totalVentas === 0 && resumen.totalCompras === 0 ? (
              <Text style={styles.emptyText}>Sin facturas registradas.</Text>
            ) : (
              <>
                {resumen.totalVentas > 0 ? (
                  <LineaResumen
                    titulo="Ventas"
                    pagadas={resumen.ventasPagadas}
                    pendientes={resumen.ventasPendientes}
                    vencidas={resumen.ventasVencidas}
                  />
                ) : null}
                {resumen.totalCompras > 0 ? (
                  <LineaResumen
                    titulo="Compras"
                    pagadas={resumen.comprasPagadas}
                    pendientes={resumen.comprasPendientes}
                    vencidas={resumen.comprasVencidas}
                  />
                ) : null}
              </>
            )}
          </Card>

          <SectionTitle title="Facturas" />
          <View style={styles.chipsRow}>
            {FILTROS_FACTURAS.map((item) => (
              <Chip
                key={item.key}
                label={item.label}
                active={filtroFacturas === item.key}
                onPress={() => setFiltroFacturas(item.key)}
              />
            ))}
          </View>

          {facturas.length === 0 ? (
            <Text style={styles.emptyText}>No hay facturas registradas para esta persona.</Text>
          ) : facturasFiltradas.length === 0 ? (
            <Text style={styles.emptyText}>No hay facturas de este tipo.</Text>
          ) : (
            facturasFiltradas.map((factura) => {
              const estadoFacturaActual = estadoFactura(factura);
              return (
                <Pressable
                  key={`${factura.tipo}-${factura.id}`}
                  onPress={() =>
                    router.push({ pathname: '/factura/[id]', params: { id: String(factura.id) } })
                  }
                >
                  <Card
                    style={[
                      styles.facturaCard,
                      { borderLeftWidth: 4, borderLeftColor: estadoFacturaActual.color },
                    ]}
                  >
                    <View style={styles.facturaTop}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.facturaTitle}>
                          {factura.numeroFactura ||
                            `${factura.tipo === 'venta' ? 'Factura' : 'Compra'} #${factura.id}`}
                        </Text>
                        <Text style={styles.facturaSubtitle}>
                          {formatearFecha(factura.fechaEmision)} ·{' '}
                          {etiquetaFormaPago(factura.metodoPago, factura.estado)}
                        </Text>
                        {factura.fechaVencimiento && factura.estado !== 'pagada' ? (
                          <Text style={styles.facturaSubtitle}>
                            Vence: {formatearFecha(factura.fechaVencimiento)}
                          </Text>
                        ) : null}
                      </View>
                      <NumeroDecimal
                        valor={factura.totalUsd}
                        decimales={2}
                        prefijo="$"
                        style={styles.facturaTotal}
                      />
                    </View>
                    <View style={styles.facturaBottom}>
                      <View style={styles.facturaBadges}>
                        <Badge
                          label={factura.tipo === 'venta' ? 'Venta' : 'Compra'}
                          tone={factura.tipo === 'venta' ? 'info' : 'neutral'}
                        />
                        <Badge label={estadoFacturaActual.label} tone={estadoFacturaActual.tone} />
                      </View>
                      <Text style={styles.facturaSaldo}>
                        Saldo: <NumeroDecimal valor={factura.saldoUsd} decimales={2} prefijo="$" />
                      </Text>
                    </View>
                  </Card>
                </Pressable>
              );
            })
          )}
        </>
      ) : null}

      <Button
        label="Volver"
        variant="outline"
        onPress={() => router.back()}
        style={{ marginTop: 10 }}
      />
      <View style={{ height: 30 }} />

      <ModalEstadoCuenta
        visible={modalEstado}
        onClose={() => setModalEstado(false)}
        persona={persona}
        facturas={facturas}
      />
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
    padding: 20,
  },
  headerCard: { padding: 16 },
  headerTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  title: { fontSize: 22, fontWeight: '800', color: COLORS.primary },
  subtitle: { fontSize: 13, color: COLORS.textSecondary, marginTop: 3 },
  badges: { alignItems: 'flex-end', gap: 4 },
  saldosGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 14 },
  saldoCard: { flexBasis: '47%', flexGrow: 1, padding: 14 },
  saldoLabel: { fontSize: 10, fontWeight: '800', color: COLORS.textMuted, letterSpacing: 0.6 },
  saldoValue: { fontSize: 18, fontWeight: '800', marginTop: 4 },
  saldosHint: { fontSize: 10.5, color: COLORS.textMuted, marginTop: 6, lineHeight: 15 },
  actionsRow: { flexDirection: 'row', gap: 8, marginTop: 14 },
  resumenCard: { padding: 14 },
  resumenLine: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginBottom: 4 },
  resumenLabel: {
    width: 58,
    fontSize: 9,
    fontWeight: '800',
    color: COLORS.textMuted,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    marginTop: 2,
  },
  resumenValues: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  resumenItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  resumenDot: { width: 6, height: 6, borderRadius: 3 },
  resumenText: { fontSize: 11, color: COLORS.textSecondary, fontWeight: '600' },
  chipsRow: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 4 },
  emptyText: { fontSize: 13, color: COLORS.textMuted, fontStyle: 'italic' },
  facturaCard: { padding: 14, marginBottom: 8 },
  facturaTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  facturaTitle: { fontSize: 14, fontWeight: '800', color: COLORS.text },
  facturaSubtitle: { fontSize: 11, color: COLORS.textSecondary, marginTop: 3 },
  facturaTotal: { fontSize: 15, fontWeight: '800', color: COLORS.primary },
  facturaBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  facturaBadges: { flexDirection: 'row', gap: 6 },
  facturaSaldo: { fontSize: 11, color: COLORS.textSecondary },
});
