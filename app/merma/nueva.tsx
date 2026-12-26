import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { requerirContexto, type ContextoNegocio } from '../../src/services/contextoService';
import { listarCatalogo, listarEstados } from '../../src/services/productoService';
import { crearMerma } from '../../src/services/mermaService';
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
import type {
  EstadoProducto,
  ProductoBase,
  ProductoConStock,
} from '../../src/db/repositories/productoRepo';

const MOTIVOS = [
  'Producto dañado',
  'Vencimiento',
  'Pérdida o extravío',
  'Error de inventario',
  'Otro',
];

export default function NuevaMerma() {
  const router = useRouter();
  const [contexto, setContexto] = useState<ContextoNegocio | null>(null);
  const [productos, setProductos] = useState<ProductoConStock[]>([]);
  const [estados, setEstados] = useState<EstadoProducto[]>([]);
  const [loading, setLoading] = useState(true);
  const [guardando, setGuardando] = useState(false);

  const [producto, setProducto] = useState<ProductoConStock | null>(null);
  const [estado, setEstado] = useState<EstadoProducto | null>(null);
  const [cantidad, setCantidad] = useState('');
  const [motivo, setMotivo] = useState(MOTIVOS[0]);
  const [detalle, setDetalle] = useState('');
  const [fecha, setFecha] = useState(hoyFechaInput());
  const [fechaError, setFechaError] = useState<string | null>(null);
  const [modalProducto, setModalProducto] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const [ctx, prods, ests] = await Promise.all([
        requerirContexto(),
        listarCatalogo(),
        listarEstados(),
      ]);
      setContexto(ctx);
      setProductos(prods);
      setEstados(ests);
    } catch (e: any) {
      Alert.alert('Error', e?.message ?? 'No se pudieron cargar los datos de la merma.');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      cargar();
    }, [cargar])
  );

  const productoCreado = (creado: ProductoBase) => {
    const nuevo: ProductoConStock = {
      ...creado,
      stock: 0,
      preciosCompraUsd: [],
      ultimoEstadoId: null,
    };
    setProductos((actuales) => [nuevo, ...actuales.filter((item) => item.id !== nuevo.id)]);
    setProducto(nuevo);
    setModalProducto(false);
  };

  const cantidadNum = parsearDecimal(cantidad) ?? 0;
  const stockSeleccionado = producto ? Number(producto.stock) || 0 : 0;
  const motivoFinal = useMemo(() => {
    const limpio = detalle.trim();
    return limpio ? `${motivo}: ${limpio}` : motivo;
  }, [detalle, motivo]);

  const limpiarFormulario = () => {
    setProducto(null);
    setEstado(null);
    setCantidad('');
    setMotivo(MOTIVOS[0]);
    setDetalle('');
    setFecha(hoyFechaInput());
    setFechaError(null);
  };

  const guardar = async () => {
    if (!contexto) return;
    if (!producto) {
      Alert.alert('Falta el producto', 'Selecciona el producto que vas a mermar.');
      return;
    }
    if (cantidadNum <= 0) {
      Alert.alert('Cantidad inválida', 'Escribe una cantidad mayor a 0.');
      return;
    }
    if (cantidadNum > stockSeleccionado + 0.0001) {
      Alert.alert(
        'Stock insuficiente',
        `El stock registrado de ${producto.nombre} es ${stockSeleccionado} ${producto.unidadDefault}.`
      );
      return;
    }
    if (motivo === 'Otro' && !detalle.trim()) {
      Alert.alert('Falta el detalle', 'Escribe qué ocurrió con el producto.');
      return;
    }
    if (!motivoFinal.trim()) {
      Alert.alert('Falta el motivo', 'Escribe el motivo de la merma.');
      return;
    }

    const fechaIso = parsearFechaInput(fecha);
    if (!fechaIso) {
      setFechaError('Usa una fecha válida en formato AAAA-MM-DD.');
      Alert.alert('Fecha inválida', 'Corrige la fecha antes de guardar la merma.');
      return;
    }

    try {
      setGuardando(true);
      await crearMerma({
        negocioId: contexto.negocio.id,
        productoBaseId: producto.id,
        estadoId: estado?.id ?? null,
        cantidad: cantidadNum,
        motivo: motivoFinal,
        fecha: fechaIso,
      });
    } catch (e: any) {
      Alert.alert('Error al guardar', e?.message ?? 'No se pudo registrar la merma.');
      return;
    } finally {
      setGuardando(false);
    }

    limpiarFormulario();
    router.replace('/merma/lista');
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
          <Text style={styles.infoTitle}>¿Qué es una merma?</Text>
          <Text style={styles.infoText}>
            Es mercancía que sale del inventario sin venderse: producto dañado, vencido o perdido.
            El stock y el costo FIFO se ajustan automáticamente.
          </Text>
        </View>

        <SectionTitle
          title="Producto"
          actionLabel="+ Producto"
          onAction={() => setModalProducto(true)}
        />
        {productos.length === 0 ? (
          <EmptyState
            icon="📦"
            title="Catálogo vacío"
            message="Primero registra los productos y sus compras para poder controlar el inventario."
            actionLabel="Crear producto"
            onAction={() => setModalProducto(true)}
          />
        ) : (
          <Card style={styles.card}>
            <Select
              label="Producto"
              value={producto?.id ?? null}
              options={productos.map((item) => ({
                label: `${item.nombre} (${item.stock} ${item.unidadDefault})`,
                value: item.id,
              }))}
              onChange={(id) => setProducto(productos.find((item) => item.id === id) ?? null)}
              placeholder="Selecciona un producto"
              searchable
            />

            <Select
              label="Estado (opcional)"
              value={estado?.id ?? 0}
              options={[
                { label: 'Sin estado', value: 0 },
                ...estados.map((item) => ({ label: item.nombre, value: item.id })),
              ]}
              onChange={(id) => setEstado(estados.find((item) => item.id === id) ?? null)}
            />

            {producto ? (
              <Text style={styles.stockHint}>
                Stock disponible: {stockSeleccionado} {producto.unidadDefault}
              </Text>
            ) : null}

            <Input
              label={`Cantidad (${producto?.unidadDefault ?? 'unidad'})`}
              value={cantidad}
              onChangeText={setCantidad}
              keyboardType="numeric"
              placeholder="0"
            />

            <Select
              label="Motivo"
              value={motivo}
              options={MOTIVOS.map((item) => ({ label: item, value: item }))}
              onChange={setMotivo}
            />

            <Input
              label={motivo === 'Otro' ? 'Detalle del motivo *' : 'Detalle (opcional)'}
              value={detalle}
              onChangeText={setDetalle}
              placeholder={
                motivo === 'Otro' ? 'Describe qué ocurrió' : 'Ej: tomates del lote del lunes'
              }
              multiline
            />

            <Input
              label="Fecha de la merma"
              value={fecha}
              onChangeText={(valor) => {
                setFecha(valor);
                setFechaError(null);
              }}
              placeholder="AAAA-MM-DD"
              hint="Por defecto se carga la fecha de hoy. Puedes cambiarla."
              error={fechaError}
            />

            <Button
              label={guardando ? 'Guardando...' : 'Registrar merma'}
              variant="danger"
              onPress={guardar}
              loading={guardando}
              disabled={!producto || cantidadNum <= 0}
            />
          </Card>
        )}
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
    backgroundColor: COLORS.warningBg,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#F5D9A8',
    marginBottom: 18,
  },
  infoTitle: { fontSize: 13, fontWeight: '800', color: COLORS.text },
  infoText: { fontSize: 12, color: COLORS.textSecondary, marginTop: 4, lineHeight: 18 },
  card: { padding: 16 },
  stockHint: {
    fontSize: 12,
    color: COLORS.primary,
    backgroundColor: COLORS.infoBg,
    padding: 10,
    borderRadius: 8,
    marginBottom: 14,
  },
});
