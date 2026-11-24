import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { requerirContexto } from '../../src/services/contextoService';
import {
  actualizarEstadoPedido,
  guardarPreciosPedido,
  pedidosDelNegocio,
} from '../../src/services/pedidoService';
import type { EstadoPedido, PedidoListado } from '../../src/db/repositories/pedidoRepo';
import {
  Badge,
  Button,
  Card,
  Chip,
  COLORS,
  EmptyState,
  SectionTitle,
} from '../../src/components/ui';
import { NumeroDecimal } from '../../src/components/NumeroDecimal';
import { ModalPreciosPedido } from '../../src/components/ModalPreciosPedido';
import { SelectorPeriodo, useFiltroPeriodo } from '../../src/components/FiltroPeriodo';
import { ListaPaginadaFooter } from '../../src/components/ListaPaginadaFooter';
import { useListaVisible } from '../../src/hooks/useListaVisible';
import { formatearFecha } from '../../src/lib/format';
import { fechaEnRango } from '../../src/lib/rangoFechas';

type Filtro = 'pendiente' | 'entregado' | 'cancelado' | 'todos';

const FILTROS: { valor: Filtro; etiqueta: string }[] = [
  { valor: 'pendiente', etiqueta: 'Pendientes' },
  { valor: 'entregado', etiqueta: 'Realizados' },
  { valor: 'cancelado', etiqueta: 'Descartados' },
  { valor: 'todos', etiqueta: 'Todos' },
];

function etiquetaEstado(estado: EstadoPedido): string {
  if (estado === 'entregado') return 'Realizado';
  if (estado === 'cancelado') return 'Descartado';
  return 'Pendiente';
}

function tonoEstado(estado: EstadoPedido): 'success' | 'danger' | 'warning' {
  if (estado === 'entregado') return 'success';
  if (estado === 'cancelado') return 'danger';
  return 'warning';
}

function esParcial(pedido: PedidoListado): boolean {
  return pedido.items.some(
    (item) => item.cantidadEntregada !== null && item.cantidadEntregada < item.cantidad
  );
}

export default function ListaPedidos() {
  const router = useRouter();
  const [pedidos, setPedidos] = useState<PedidoListado[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<Filtro>('pendiente');
  const [procesando, setProcesando] = useState<number | null>(null);
  const [pedidoParaFacturar, setPedidoParaFacturar] = useState<PedidoListado | null>(null);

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
  } = useFiltroPeriodo('todo');

  const cargar = useCallback(async () => {
    try {
      setError(null);
      const contexto = await requerirContexto();
      const lista = await pedidosDelNegocio(contexto.negocio.id);
      setPedidos(lista);
    } catch (e: any) {
      setError(e?.message ?? 'No se pudieron cargar los pedidos.');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      cargar();
    }, [cargar])
  );

  const filtrados = useMemo(() => {
    const porEstado =
      filtro === 'todos' ? pedidos : pedidos.filter((pedido) => pedido.estado === filtro);
    return porEstado.filter((pedido) => (rango ? fechaEnRango(pedido.fechaPedido, rango) : false));
  }, [filtro, pedidos, rango]);

  const listaVisible = useListaVisible(filtrados, {
    resetKey: `${rango?.desde ?? ''}|${rango?.hasta ?? ''}|${filtro}`,
  });

  const cambiarEstado = (pedido: PedidoListado, estado: EstadoPedido) => {
    const esRealizado = estado === 'entregado';
    Alert.alert(
      esRealizado ? 'Marcar como realizado' : 'Descartar pedido',
      esRealizado
        ? `¿Confirmas que el pedido de ${pedido.persona} ya fue entregado?`
        : `¿Confirmas que el pedido de ${pedido.persona} no se va a realizar?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: esRealizado ? 'Sí, realizado' : 'Sí, descartar',
          style: esRealizado ? 'default' : 'destructive',
          onPress: async () => {
            try {
              setProcesando(pedido.id);
              const contexto = await requerirContexto();
              await actualizarEstadoPedido(contexto.negocio.id, pedido.id, estado);
              await cargar();
            } catch (e: any) {
              Alert.alert('Error', e?.message ?? 'No se pudo actualizar el pedido.');
            } finally {
              setProcesando(null);
            }
          },
        },
      ]
    );
  };

  const facturarPedido = async (
    precios: { itemId: number; precioUsd: number; cantidadEntregada: number }[]
  ) => {
    if (!pedidoParaFacturar) return;
    const pedidoId = pedidoParaFacturar.id;
    await guardarPreciosPedido(pedidoId, precios);
    setPedidoParaFacturar(null);
    router.push({ pathname: '/venta/nueva', params: { pedidoId: String(pedidoId) } });
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  const pendientes = pedidos.filter((pedido) => pedido.estado === 'pendiente').length;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Card style={styles.hero}>
        <Text style={styles.heroLabel}>PEDIDOS Y ENCARGOS</Text>
        <NumeroDecimal
          valor={pendientes}
          decimales={0}
          style={styles.heroValue}
          decimalStyle={styles.heroDecimal}
        />
        <Text style={styles.heroSub}>pedidos pendientes de realizar</Text>
      </Card>

      <SectionTitle
        title="Pedidos"
        actionLabel="+ Nuevo pedido"
        onAction={() => router.push('/pedido/nuevo')}
      />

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
        resumen={`${filtrados.length} pedidos`}
      />

      <View style={styles.chipsRow}>
        {FILTROS.map((opcion) => (
          <Chip
            key={opcion.valor}
            label={opcion.etiqueta}
            active={filtro === opcion.valor}
            onPress={() => setFiltro(opcion.valor)}
          />
        ))}
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      {filtrados.length === 0 ? (
        <EmptyState
          icon="📝"
          title="Sin pedidos en esta lista"
          message="Anota lo que te encargó un cliente. Los pedidos no afectan stock, ventas ni caja."
          actionLabel="Registrar pedido"
          onAction={() => router.push('/pedido/nuevo')}
        />
      ) : (
        <>
          {listaVisible.recortados.map((pedido) => (
            <Card key={pedido.id} style={styles.pedidoCard}>
              <View style={styles.pedidoTop}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.pedidoCliente}>{pedido.persona}</Text>
                  <Text style={styles.pedidoFecha}>
                    Pedido: {formatearFecha(pedido.fechaPedido)}
                    {pedido.fechaEntregaEstimada
                      ? ` · Entrega: ${formatearFecha(pedido.fechaEntregaEstimada)}`
                      : ''}
                  </Text>
                  {pedido.telefono ? (
                    <Text style={styles.pedidoTelefono}>Tel: {pedido.telefono}</Text>
                  ) : null}
                </View>
                <View style={styles.badgesColumn}>
                  <Badge label={etiquetaEstado(pedido.estado)} tone={tonoEstado(pedido.estado)} />
                  {esParcial(pedido) ? <Badge label="Parcial" tone="warning" /> : null}
                </View>
              </View>

              <View style={styles.itemsBox}>
                {pedido.items.map((item) => (
                  <Text key={item.id} style={styles.itemLine}>
                    • {item.cantidad} {item.unidad} {item.producto}
                    {item.estado ? ` (${item.estado})` : ''}
                    {item.cantidadEntregada !== null && item.cantidadEntregada !== item.cantidad
                      ? ` · entregado ${item.cantidadEntregada} ${item.unidad}`
                      : ''}
                    {item.nota ? ` · ${item.nota}` : ''}
                  </Text>
                ))}
              </View>

              {pedido.nota ? <Text style={styles.nota}>Nota: {pedido.nota}</Text> : null}

              <View style={styles.pedidoBottom}>
                <Text style={styles.totalLabel}>PRODUCTOS DEL PEDIDO</Text>
                <Text style={styles.cantidadText}>
                  {pedido.cantidadItems} {pedido.cantidadItems === 1 ? 'producto' : 'productos'}
                </Text>
              </View>

              {pedido.estado === 'pendiente' ? (
                <Button
                  label="Facturar pedido"
                  compact
                  onPress={() => setPedidoParaFacturar(pedido)}
                  style={{ marginBottom: 8 }}
                />
              ) : null}

              {pedido.facturaId ? (
                <Button
                  label="Ver factura"
                  variant="outline"
                  compact
                  onPress={() =>
                    router.push({
                      pathname: '/factura/[id]',
                      params: { id: String(pedido.facturaId) },
                    })
                  }
                  style={{ marginBottom: 8 }}
                />
              ) : null}

              {pedido.estado === 'pendiente' ? (
                <View style={styles.actions}>
                  <Button
                    label="Marcar realizado"
                    variant="secondary"
                    compact
                    onPress={() => cambiarEstado(pedido, 'entregado')}
                    loading={procesando === pedido.id}
                    style={{ flex: 1 }}
                  />
                  <Button
                    label="Descartar"
                    variant="danger"
                    compact
                    onPress={() => cambiarEstado(pedido, 'cancelado')}
                    loading={procesando === pedido.id}
                    style={{ flex: 1 }}
                  />
                </View>
              ) : null}
            </Card>
          ))}
          <ListaPaginadaFooter
            mostrados={listaVisible.mostrados}
            total={listaVisible.total}
            onVerMas={listaVisible.mostrarMas}
            etiqueta="pedidos"
          />
        </>
      )}
      <View style={{ height: 40 }} />

      <ModalPreciosPedido
        visible={pedidoParaFacturar !== null}
        pedido={pedidoParaFacturar}
        onClose={() => setPedidoParaFacturar(null)}
        onConfirm={facturarPedido}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: 20, paddingBottom: 60 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.bg },
  hero: { padding: 20, backgroundColor: COLORS.primaryDark, marginBottom: 4 },
  heroLabel: { fontSize: 10, fontWeight: '800', color: '#8FB8D4', letterSpacing: 1 },
  heroValue: { fontSize: 34, fontWeight: '800', color: '#FFFFFF', marginVertical: 4 },
  heroDecimal: { color: 'rgba(255,255,255,0.55)' },
  heroSub: { fontSize: 11, color: '#B9D7EA' },
  chipsRow: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 4 },
  error: { color: COLORS.danger, marginBottom: 10 },
  pedidoCard: { padding: 14, marginBottom: 12 },
  pedidoTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  badgesColumn: { alignItems: 'flex-end', gap: 4 },
  pedidoCliente: { fontSize: 16, fontWeight: '800', color: COLORS.text },
  pedidoFecha: { fontSize: 11, color: COLORS.textSecondary, marginTop: 3 },
  pedidoTelefono: { fontSize: 11, color: COLORS.textMuted, marginTop: 2 },
  itemsBox: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    gap: 3,
  },
  itemLine: { fontSize: 12, color: COLORS.textSecondary, lineHeight: 18 },
  nota: { fontSize: 11, color: COLORS.textMuted, marginTop: 8, fontStyle: 'italic' },
  pedidoBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginTop: 10,
  },
  totalLabel: { fontSize: 9, fontWeight: '800', color: COLORS.textMuted, letterSpacing: 0.7 },
  cantidadText: { fontSize: 12, fontWeight: '700', color: COLORS.primary },
  actions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
});
