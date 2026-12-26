import { useCallback, useRef, useState } from 'react';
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
import { requerirContexto, type ContextoNegocio } from '../../src/services/contextoService';
import { listarPersonas } from '../../src/services/personaService';
import { listarCatalogo, listarEstados } from '../../src/services/productoService';
import { registrarPedido } from '../../src/services/pedidoService';
import {
  Button,
  Card,
  COLORS,
  EmptyState,
  Input,
  SectionTitle,
  Select,
} from '../../src/components/ui';
import { TecladoSeguro } from '../../src/components/TecladoSeguro';
import { ModalProducto } from '../../src/components/ModalProducto';
import { hoyFechaInput, parsearFechaInput } from '../../src/lib/format';
import { parsearDecimal } from '../../src/lib/numeros';
import { descripcionPersona } from '../../src/lib/personas';
import type { PersonaConSaldo } from '../../src/db/repositories/personaRepo';
import type {
  EstadoProducto,
  ProductoBase,
  ProductoConStock,
} from '../../src/db/repositories/productoRepo';

interface ItemPedido {
  key: number;
  productoBaseId: number;
  productoNombre: string;
  unidad: string;
  estadoId: number | null;
  estadoNombre: string | null;
  cantidad: number;
  nota: string;
}

export default function NuevoPedido() {
  const router = useRouter();
  const siguienteKey = useRef(1);
  const [contexto, setContexto] = useState<ContextoNegocio | null>(null);
  const [clientes, setClientes] = useState<PersonaConSaldo[]>([]);
  const [productos, setProductos] = useState<ProductoConStock[]>([]);
  const [estados, setEstados] = useState<EstadoProducto[]>([]);
  const [loading, setLoading] = useState(true);
  const [guardando, setGuardando] = useState(false);

  const [clienteId, setClienteId] = useState<number | null>(null);
  const [fecha, setFecha] = useState(hoyFechaInput());
  const [fechaError, setFechaError] = useState<string | null>(null);
  const [entrega, setEntrega] = useState('');
  const [nota, setNota] = useState('');

  const [productoId, setProductoId] = useState<number | null>(null);
  const [estadoId, setEstadoId] = useState<number | null>(null);
  const [cantidad, setCantidad] = useState('');
  const [notaLinea, setNotaLinea] = useState('');
  const [items, setItems] = useState<ItemPedido[]>([]);
  const [modalProducto, setModalProducto] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const [ctx, listaClientes, catalogo, listaEstados] = await Promise.all([
        requerirContexto(),
        listarPersonas('clientes'),
        listarCatalogo(),
        listarEstados(),
      ]);
      setContexto(ctx);
      setClientes(listaClientes);
      setProductos(catalogo);
      setEstados(listaEstados);
    } catch (e: any) {
      Alert.alert('Error', e?.message ?? 'No se pudieron cargar los datos del pedido.');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      cargar();
    }, [cargar])
  );

  const limpiarEntrada = () => {
    setProductoId(null);
    setEstadoId(null);
    setCantidad('');
    setNotaLinea('');
  };

  const limpiarFormulario = () => {
    setClienteId(null);
    setFecha(hoyFechaInput());
    setFechaError(null);
    setEntrega('');
    setNota('');
    limpiarEntrada();
    setItems([]);
  };

  const productoSeleccionado = productos.find((item) => item.id === productoId);
  const unidadSeleccionada = productoSeleccionado?.unidadDefault?.trim() || 'kg';

  const productoCreado = (creado: ProductoBase) => {
    const nuevo: ProductoConStock = {
      ...creado,
      stock: 0,
      preciosCompraUsd: [],
      ultimoEstadoId: null,
    };
    setProductos((actuales) => [nuevo, ...actuales.filter((item) => item.id !== nuevo.id)]);
    setProductoId(nuevo.id);
    setModalProducto(false);
  };

  const agregarProducto = () => {
    if (!productoId) {
      Alert.alert('Falta el producto', 'Selecciona el producto que pidió el cliente.');
      return;
    }

    const cantidadNum = parsearDecimal(cantidad) ?? 0;
    if (cantidadNum <= 0) {
      Alert.alert('Cantidad inválida', 'Escribe una cantidad mayor a 0.');
      return;
    }

    const producto = productos.find((item) => item.id === productoId);
    if (!producto) {
      Alert.alert('Producto inválido', 'El producto seleccionado ya no está disponible.');
      return;
    }

    const estado = estados.find((item) => item.id === estadoId) ?? null;
    const key = siguienteKey.current;
    siguienteKey.current += 1;

    setItems((actuales) => [
      ...actuales,
      {
        key,
        productoBaseId: producto.id,
        productoNombre: producto.nombre,
        unidad: producto.unidadDefault ?? 'kg',
        estadoId: estado?.id ?? null,
        estadoNombre: estado?.nombre ?? null,
        cantidad: cantidadNum,
        nota: notaLinea.trim(),
      },
    ]);

    limpiarEntrada();
  };

  const quitarItem = (key: number) => {
    setItems((actuales) => actuales.filter((item) => item.key !== key));
  };

  const guardar = async () => {
    if (!contexto) return;
    if (!clienteId) {
      Alert.alert('Falta el cliente', 'Selecciona el cliente del pedido.');
      return;
    }
    if (items.length === 0) {
      Alert.alert('Pedido vacío', 'Agrega al menos un producto al pedido.');
      return;
    }

    const fechaIso = parsearFechaInput(fecha);
    if (!fechaIso) {
      setFechaError('Usa una fecha válida en formato AAAA-MM-DD.');
      Alert.alert('Fecha inválida', 'Corrige la fecha del pedido antes de guardar.');
      return;
    }

    let entregaIso: string | null = null;
    if (entrega.trim()) {
      entregaIso = parsearFechaInput(entrega);
      if (!entregaIso) {
        Alert.alert('Fecha inválida', 'La fecha de entrega debe usar el formato AAAA-MM-DD.');
        return;
      }
    }

    try {
      setGuardando(true);
      await registrarPedido({
        negocioId: contexto.negocio.id,
        personaId: clienteId,
        fechaPedido: fechaIso,
        fechaEntregaEstimada: entregaIso,
        nota,
        items: items.map((item) => ({
          productoBaseId: item.productoBaseId,
          estadoId: item.estadoId,
          cantidad: item.cantidad,
          nota: item.nota || null,
        })),
      });
    } catch (e: any) {
      Alert.alert('Error al guardar', e?.message ?? 'No se pudo registrar el pedido.');
      return;
    } finally {
      setGuardando(false);
    }

    limpiarFormulario();
    Alert.alert(
      'Pedido registrado',
      'El pedido quedó pendiente. Puedes marcarlo como realizado o descartarlo.',
      [
        { text: 'Registrar otro', style: 'default' },
        { text: 'Ver pedidos', onPress: () => router.replace('/pedido/lista') },
      ]
    );
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  return (
    <TecladoSeguro>
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        <View style={styles.infoBox}>
          <Text style={styles.infoTitle}>Pedido u encargo</Text>
          <Text style={styles.infoText}>
            Aquí se anota lo que el cliente pidió, aunque todavía no lo tengas. No se pide precio ni
            se descuenta stock. Puedes agregar un comentario por producto si hace falta.
          </Text>
        </View>

        <SectionTitle
          title="Cliente"
          actionLabel="+ Cliente"
          onAction={() => router.push('/cliente/nuevo')}
        />
        {clientes.length === 0 ? (
          <EmptyState
            icon="👥"
            title="No hay clientes"
            message="Registra un cliente para poder anotar sus pedidos."
            actionLabel="Crear cliente"
            onAction={() => router.push('/cliente/nuevo')}
          />
        ) : (
          <Card style={styles.card}>
            <Select
              label="Cliente *"
              value={clienteId}
              options={clientes.map((cliente) => ({
                label: cliente.nombre,
                value: cliente.id,
                description: descripcionPersona(cliente),
              }))}
              onChange={setClienteId}
              placeholder="Selecciona un cliente"
              searchable
            />
            <Input
              label="Fecha del pedido *"
              value={fecha}
              onChangeText={(valor) => {
                setFecha(valor);
                setFechaError(null);
              }}
              placeholder="AAAA-MM-DD"
              error={fechaError}
              hint="Por defecto se carga la fecha de hoy."
            />
            <Input
              label="Entrega estimada (opcional)"
              value={entrega}
              onChangeText={setEntrega}
              placeholder="AAAA-MM-DD"
            />
            <Input
              label="Nota general (opcional)"
              value={nota}
              onChangeText={setNota}
              placeholder="Ej: pasar por el local el viernes"
              multiline
            />
          </Card>
        )}

        <SectionTitle title={`Productos agregados (${items.length})`} />
        <Text style={styles.itemsHint}>
          Elige un producto, la cantidad y un comentario si hace falta. Luego pulsa “Agregar a la
          lista” y repite el proceso con todos los productos que quieras.
        </Text>

        {productos.length === 0 ? (
          <EmptyState
            icon="📦"
            title="Catálogo vacío"
            message="Registra productos en el catálogo para armar el pedido."
            actionLabel="Crear producto"
            onAction={() => setModalProducto(true)}
          />
        ) : (
          <Card style={styles.card}>
            <Select
              label="Producto *"
              value={productoId}
              options={productos.map((producto) => ({
                label: `${producto.nombre} (${producto.unidadDefault ?? 'kg'})`,
                value: producto.id,
              }))}
              onChange={setProductoId}
              placeholder="Selecciona un producto"
              searchable
              actionLabel="+ Producto"
              onAction={() => setModalProducto(true)}
            />

            <Select
              label="Estado (opcional)"
              value={estadoId ?? 0}
              options={[
                { label: 'Sin estado', value: 0 },
                ...estados.map((estado) => ({ label: estado.nombre, value: estado.id })),
              ]}
              onChange={(id) => setEstadoId(id || null)}
            />

            <Input
              label={`Cantidad (${unidadSeleccionada}) *`}
              value={cantidad}
              onChangeText={setCantidad}
              keyboardType="numeric"
              placeholder="0,00"
              hint={`Escribe la cantidad en ${unidadSeleccionada}. Ej: 2,5`}
            />

            <Input
              label="Comentario del producto (opcional)"
              value={notaLinea}
              onChangeText={setNotaLinea}
              placeholder="Ej: bien maduro, sin tallo, en bolsa aparte"
              multiline
            />

            <Button
              label="Agregar a la lista"
              variant="secondary"
              onPress={agregarProducto}
              disabled={!productoId || !cantidad.trim()}
            />
          </Card>
        )}

        {items.length === 0 ? (
          <Text style={styles.emptyItems}>Todavía no has agregado productos a este pedido.</Text>
        ) : (
          items.map((item, index) => (
            <Card key={item.key} style={styles.itemCard}>
              <View style={styles.itemRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemTitle}>
                    {index + 1}. {item.productoNombre}
                  </Text>
                  <Text style={styles.itemDetail}>
                    {item.cantidad} {item.unidad}
                    {item.estadoNombre ? ` · ${item.estadoNombre}` : ''}
                  </Text>
                  {item.nota ? <Text style={styles.itemNote}>{item.nota}</Text> : null}
                </View>
                <Pressable onPress={() => quitarItem(item.key)} accessibilityRole="button">
                  <Text style={styles.removeText}>Quitar</Text>
                </Pressable>
              </View>
            </Card>
          ))
        )}

        <Button
          label={guardando ? 'Guardando...' : 'Registrar pedido'}
          onPress={guardar}
          loading={guardando}
          disabled={clientes.length === 0 || items.length === 0}
          style={{ marginTop: 16 }}
        />
        <Button
          label="Ver pedidos registrados"
          variant="outline"
          onPress={() => router.replace('/pedido/lista')}
          style={{ marginTop: 10 }}
        />
        <View style={{ height: 30 }} />
      </ScrollView>
      <ModalProducto
        visible={modalProducto}
        onClose={() => setModalProducto(false)}
        onCreated={productoCreado}
      />
    </TecladoSeguro>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: 20, paddingBottom: 60 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.bg },
  infoBox: {
    backgroundColor: COLORS.infoBg,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#D6E6F2',
    marginBottom: 8,
  },
  infoTitle: { fontSize: 13, fontWeight: '800', color: COLORS.text },
  infoText: { fontSize: 12, color: COLORS.textSecondary, marginTop: 4, lineHeight: 18 },
  card: { padding: 16 },
  itemsHint: { fontSize: 12, color: COLORS.textSecondary, marginBottom: 12, lineHeight: 17 },
  emptyItems: {
    fontSize: 12,
    color: COLORS.textMuted,
    fontStyle: 'italic',
    marginTop: 4,
    marginBottom: 8,
  },
  itemCard: { padding: 14, marginBottom: 10 },
  itemRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  itemTitle: { fontSize: 15, fontWeight: '800', color: COLORS.text },
  itemDetail: { fontSize: 12, color: COLORS.textSecondary, marginTop: 3 },
  itemNote: { fontSize: 11, color: COLORS.textMuted, marginTop: 4, fontStyle: 'italic' },
  removeText: { fontSize: 11, color: COLORS.danger, fontWeight: '700', marginTop: 2 },
});
