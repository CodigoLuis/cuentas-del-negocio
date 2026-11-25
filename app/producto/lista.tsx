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
  activarCategoriaCatalogo,
  activarEstadoCatalogo,
  activarProductoCatalogo,
  desactivarCategoriaCatalogo,
  desactivarEstadoCatalogo,
  desactivarProductoCatalogo,
  eliminarCategoriaCatalogo,
  eliminarEstadoCatalogo,
  eliminarProductoCatalogo,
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
        listarCatalogo(true),
        listarEstados(true),
        listarCategoriasRegistradas(true),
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

  const activarRegistro = async (accion: () => Promise<void>) => {
    try {
      await accion();
      await cargar();
      Alert.alert('Activado', 'El registro volvió a estar disponible.');
    } catch (e: any) {
      Alert.alert('No se pudo activar', e?.message ?? 'Inténtalo de nuevo.');
    }
  };

  const confirmarEliminar = (titulo: string, mensaje: string, accion: () => Promise<void>) => {
    Alert.alert(titulo, `${mensaje} No se borrará el historial; solo dejará de aparecer.`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: () => {
          Alert.alert(
            'Confirmación final',
            '¿Confirmas que deseas eliminarlo del catálogo?',
            [
              { text: 'No, volver', style: 'cancel' },
              {
                text: 'Sí, eliminar',
                style: 'destructive',
                onPress: async () => {
                  try {
                    await accion();
                    await cargar();
                    Alert.alert('Eliminado', 'El registro ya no aparecerá en el catálogo.');
                  } catch (e: any) {
                    Alert.alert('No se pudo eliminar', e?.message ?? 'Inténtalo de nuevo.');
                  }
                },
              },
            ],
            { cancelable: true }
          );
        },
      },
    ]);
  };

  const productosFiltrados = useMemo(() => {
    const texto = busqueda.trim().toLowerCase();
    const filtrados = !texto
      ? productos
      : productos.filter(
          (producto) =>
            producto.nombre.toLowerCase().includes(texto) ||
            (producto.categoria ?? '').toLowerCase().includes(texto)
        );
    return [...filtrados].sort((a, b) => {
      if (a.activo !== b.activo) return a.activo ? -1 : 1;
      return a.nombre.localeCompare(b.nombre, 'es');
    });
  }, [busqueda, productos]);

  const categoriasOrdenadas = useMemo(
    () =>
      [...categorias].sort((a, b) => {
        if (a.activo !== b.activo) return a.activo ? -1 : 1;
        return a.nombre.localeCompare(b.nombre, 'es');
      }),
    [categorias]
  );

  const estadosOrdenados = useMemo(
    () =>
      [...estados].sort((a, b) => {
        if (a.activo !== b.activo) return a.activo ? -1 : 1;
        return a.nombre.localeCompare(b.nombre, 'es');
      }),
    [estados]
  );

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
                  subtitle={`${producto.categoria || 'Sin categoría'} · ${producto.unidadDefault}${
                    producto.activo ? '' : ' · Desactivado'
                  }`}
                  rightText={`${producto.stock} ${producto.unidadDefault}`}
                  rightTone={producto.activo && producto.stock > 0 ? 'success' : 'danger'}
                />
                <View style={styles.itemActions}>
                  {producto.activo ? (
                    <>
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
                    </>
                  ) : (
                    <>
                      <Pressable
                        onPress={() => activarRegistro(() => activarProductoCatalogo(producto.id))}
                        accessibilityRole="button"
                      >
                        <Text style={styles.actionLink}>Activar</Text>
                      </Pressable>
                      <Pressable
                        onPress={() =>
                          confirmarEliminar(
                            'Eliminar producto',
                            `¿Eliminar "${producto.nombre}" del catálogo?`,
                            () => eliminarProductoCatalogo(producto.id)
                          )
                        }
                        accessibilityRole="button"
                      >
                        <Text style={styles.actionDanger}>Eliminar</Text>
                      </Pressable>
                    </>
                  )}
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
          categoriasOrdenadas.map((categoria, index) => (
            <View key={categoria.id}>
              {index > 0 ? <Divider /> : null}
              <View style={styles.simpleRow}>
                <Text style={styles.simpleTitle}>
                  {categoria.nombre}
                  {categoria.activo ? '' : ' · Desactivada'}
                </Text>
                <View style={styles.rowActions}>
                  {categoria.activo ? (
                    <>
                      <Pressable
                        onPress={() => abrirCategoria(categoria)}
                        accessibilityRole="button"
                      >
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
                    </>
                  ) : (
                    <>
                      <Pressable
                        onPress={() =>
                          activarRegistro(() => activarCategoriaCatalogo(categoria.id))
                        }
                        accessibilityRole="button"
                      >
                        <Text style={styles.actionLink}>Activar</Text>
                      </Pressable>
                      <Pressable
                        onPress={() =>
                          confirmarEliminar(
                            'Eliminar categoría',
                            `¿Eliminar "${categoria.nombre}" del catálogo?`,
                            () => eliminarCategoriaCatalogo(categoria.id)
                          )
                        }
                        accessibilityRole="button"
                      >
                        <Text style={styles.actionDanger}>Eliminar</Text>
                      </Pressable>
                    </>
                  )}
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
          estadosOrdenados.map((estado, index) => (
            <View key={estado.id}>
              {index > 0 ? <Divider /> : null}
              <View style={styles.simpleRow}>
                <Text style={styles.simpleTitle}>
                  {estado.nombre}
                  {estado.activo ? '' : ' · Desactivado'}
                </Text>
                <View style={styles.rowActions}>
                  {estado.activo ? (
                    <>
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
                    </>
                  ) : (
                    <>
                      <Pressable
                        onPress={() => activarRegistro(() => activarEstadoCatalogo(estado.id))}
                        accessibilityRole="button"
                      >
                        <Text style={styles.actionLink}>Activar</Text>
                      </Pressable>
                      <Pressable
                        onPress={() =>
                          confirmarEliminar(
                            'Eliminar estado',
                            `¿Eliminar "${estado.nombre}" del catálogo?`,
                            () => eliminarEstadoCatalogo(estado.id)
                          )
                        }
                        accessibilityRole="button"
                      >
                        <Text style={styles.actionDanger}>Eliminar</Text>
                      </Pressable>
                    </>
                  )}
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
