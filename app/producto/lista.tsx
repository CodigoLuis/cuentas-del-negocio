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
import { useFocusEffect } from 'expo-router';
import {
  desactivarCategoriaCatalogo,
  desactivarEstadoCatalogo,
  desactivarProductoCatalogo,
  listarCatalogo,
  listarCategoriasRegistradas,
  listarEstados,
} from '../../src/services/productoService';
import { ModalProducto } from '../../src/components/ModalProducto';
import { ModalEstado } from '../../src/components/ModalEstado';
import { ModalCategoria } from '../../src/components/ModalCategoria';
import {
  Card,
  COLORS,
  Divider,
  EmptyState,
  Input,
  ListRow,
  SectionTitle,
} from '../../src/components/ui';
import { ListaPaginadaFooter } from '../../src/components/ListaPaginadaFooter';
import { useListaVisible } from '../../src/hooks/useListaVisible';
import type {
  CategoriaProducto,
  EstadoProducto,
  ProductoConStock,
} from '../../src/db/repositories/productoRepo';

export default function CatalogoProductos() {
  const [productos, setProductos] = useState<ProductoConStock[]>([]);
  const [estados, setEstados] = useState<EstadoProducto[]>([]);
  const [categorias, setCategorias] = useState<CategoriaProducto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalProducto, setModalProducto] = useState(false);
  const [productoEditando, setProductoEditando] = useState<ProductoConStock | null>(null);
  const [modalEstado, setModalEstado] = useState(false);
  const [estadoEditando, setEstadoEditando] = useState<EstadoProducto | null>(null);
  const [modalCategoria, setModalCategoria] = useState(false);
  const [categoriaEditando, setCategoriaEditando] = useState<CategoriaProducto | null>(null);
  const [busqueda, setBusqueda] = useState('');

  const cargar = useCallback(async () => {
    try {
      setError(null);
      const [catalogo, listaEstados, listaCategorias] = await Promise.all([
        listarCatalogo(),
        listarEstados(),
        listarCategoriasRegistradas(),
      ]);
      setProductos(catalogo);
      setEstados(listaEstados);
      setCategorias(listaCategorias);
    } catch (e: any) {
      setError(e?.message ?? 'No se pudo cargar el catálogo.');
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

  const abrirProducto = (producto: ProductoConStock | null) => {
    setProductoEditando(producto);
    setModalProducto(true);
  };

  const abrirEstado = (estado: EstadoProducto | null) => {
    setEstadoEditando(estado);
    setModalEstado(true);
  };

  const abrirCategoria = (categoria: CategoriaProducto | null) => {
    setCategoriaEditando(categoria);
    setModalCategoria(true);
  };

  const confirmarDesactivar = (titulo: string, mensaje: string, accion: () => Promise<void>) => {
    Alert.alert(titulo, mensaje, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Desactivar',
        style: 'destructive',
        onPress: async () => {
          try {
            await accion();
            await cargar();
            Alert.alert('Desactivado', 'El registro ya no aparecerá en las listas.');
          } catch (e: any) {
            Alert.alert('No se pudo desactivar', e?.message ?? 'Inténtalo de nuevo.');
          }
        },
      },
    ]);
  };

  const productosFiltrados = useMemo(() => {
    const texto = busqueda.trim().toLowerCase();
    if (!texto) return productos;
    return productos.filter(
      (producto) =>
        producto.nombre.toLowerCase().includes(texto) ||
        (producto.categoria ?? '').toLowerCase().includes(texto)
    );
  }, [busqueda, productos]);

  const listaVisible = useListaVisible(productosFiltrados, {
    resetKey: busqueda,
  });

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Catálogo y estados</Text>
      <Text style={styles.subtitle}>Productos, existencias, categorías y estados</Text>

      <Input
        placeholder="Buscar producto o categoría..."
        value={busqueda}
        onChangeText={setBusqueda}
        containerStyle={{ marginBottom: 10 }}
      />

      <SectionTitle
        title={`Productos (${productosFiltrados.length})`}
        actionLabel="+ Producto"
        onAction={() => abrirProducto(null)}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {productosFiltrados.length === 0 ? (
        <EmptyState
          icon="📦"
          title={busqueda ? 'Sin resultados' : 'Catálogo vacío'}
          message={
            busqueda
              ? 'No hay productos que coincidan con la búsqueda.'
              : 'Registra tu primer producto para empezar a controlar el inventario.'
          }
          actionLabel="Crear producto"
          onAction={() => abrirProducto(null)}
        />
      ) : (
        <>
          <Card style={styles.card}>
            {listaVisible.recortados.map((producto, index) => (
              <View key={producto.id}>
                {index > 0 ? <Divider /> : null}
                <ListRow
                  title={producto.nombre}
                  subtitle={`${producto.categoria || 'Sin categoría'} · ${producto.unidadDefault}`}
                  rightText={`${producto.stock} ${producto.unidadDefault}`}
                  rightTone={producto.stock <= 0 ? 'danger' : 'success'}
                />
                <View style={styles.itemActions}>
                  <Pressable onPress={() => abrirProducto(producto)} accessibilityRole="button">
                    <Text style={styles.actionLink}>Editar</Text>
                  </Pressable>
                  <Pressable
                    onPress={() =>
                      confirmarDesactivar(
                        'Desactivar producto',
                        `¿Desactivar "${producto.nombre}"? No se borrará su historial.`,
                        () => desactivarProductoCatalogo(producto.id)
                      )
                    }
                    accessibilityRole="button"
                  >
                    <Text style={styles.actionDanger}>Desactivar</Text>
                  </Pressable>
                </View>
              </View>
            ))}
          </Card>
          <ListaPaginadaFooter
            mostrados={listaVisible.mostrados}
            total={listaVisible.total}
            onVerMas={listaVisible.mostrarMas}
            etiqueta="productos"
          />
        </>
      )}

      <SectionTitle
        title="Categorías"
        actionLabel="+ Categoría"
        onAction={() => abrirCategoria(null)}
      />
      <Card style={styles.card}>
        {categorias.length === 0 ? (
          <Text style={styles.emptyText}>No hay categorías registradas.</Text>
        ) : (
          categorias.map((categoria, index) => (
            <View key={categoria.id}>
              {index > 0 ? <Divider /> : null}
              <View style={styles.simpleRow}>
                <Text style={styles.simpleTitle}>{categoria.nombre}</Text>
                <View style={styles.rowActions}>
                  <Pressable onPress={() => abrirCategoria(categoria)} accessibilityRole="button">
                    <Text style={styles.actionLink}>Editar</Text>
                  </Pressable>
                  <Pressable
                    onPress={() =>
                      confirmarDesactivar(
                        'Desactivar categoría',
                        `¿Desactivar "${categoria.nombre}"? Los productos existentes conservarán la categoría.`,
                        () => desactivarCategoriaCatalogo(categoria.id)
                      )
                    }
                    accessibilityRole="button"
                  >
                    <Text style={styles.actionDanger}>Desactivar</Text>
                  </Pressable>
                </View>
              </View>
            </View>
          ))
        )}
      </Card>

      <SectionTitle
        title="Estados de producto"
        actionLabel="+ Estado"
        onAction={() => abrirEstado(null)}
      />
      <Card style={styles.card}>
        {estados.length === 0 ? (
          <Text style={styles.emptyText}>No hay estados registrados.</Text>
        ) : (
          estados.map((estado, index) => (
            <View key={estado.id}>
              {index > 0 ? <Divider /> : null}
              <View style={styles.simpleRow}>
                <Text style={styles.simpleTitle}>{estado.nombre}</Text>
                <View style={styles.rowActions}>
                  <Pressable onPress={() => abrirEstado(estado)} accessibilityRole="button">
                    <Text style={styles.actionLink}>Editar</Text>
                  </Pressable>
                  <Pressable
                    onPress={() =>
                      confirmarDesactivar(
                        'Desactivar estado',
                        `¿Desactivar "${estado.nombre}"? No se borrará el historial que lo usa.`,
                        () => desactivarEstadoCatalogo(estado.id)
                      )
                    }
                    accessibilityRole="button"
                  >
                    <Text style={styles.actionDanger}>Desactivar</Text>
                  </Pressable>
                </View>
              </View>
            </View>
          ))
        )}
      </Card>

      <ModalProducto
        visible={modalProducto}
        onClose={() => setModalProducto(false)}
        onCreated={() => cargar()}
        producto={productoEditando}
      />
      <ModalEstado
        visible={modalEstado}
        onClose={() => setModalEstado(false)}
        onCreated={() => cargar()}
        estado={estadoEditando}
      />
      <ModalCategoria
        visible={modalCategoria}
        onClose={() => setModalCategoria(false)}
        onCreated={() => cargar()}
        categoria={categoriaEditando}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: 20, paddingBottom: 60 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.bg },
  title: { fontSize: 24, fontWeight: '800', color: COLORS.primary },
  subtitle: { fontSize: 13, color: COLORS.textSecondary, marginTop: 2 },
  card: { padding: 16 },
  emptyText: { color: COLORS.textMuted, fontSize: 13, fontStyle: 'italic' },
  error: { color: COLORS.danger, marginBottom: 10 },
  itemActions: { flexDirection: 'row', gap: 14, marginTop: 4, marginBottom: 8 },
  rowActions: { flexDirection: 'row', gap: 14 },
  simpleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 8,
  },
  simpleTitle: { flex: 1, fontSize: 14, fontWeight: '700', color: COLORS.text },
  actionLink: { fontSize: 11, color: COLORS.primary, fontWeight: '800' },
  actionDanger: { fontSize: 11, color: COLORS.danger, fontWeight: '800' },
});
