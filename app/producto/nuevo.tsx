import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import {
  listarCatalogo,
  listarCategorias,
  registrarProducto,
} from '../../src/services/productoService';
import { ModalCategoria } from '../../src/components/ModalCategoria';
import {
  Badge,
  Button,
  Card,
  COLORS,
  Divider,
  Input,
  ListRow,
  SectionTitle,
  Select,
} from '../../src/components/ui';
import { TecladoSeguro } from '../../src/components/TecladoSeguro';
import type { ProductoConStock } from '../../src/db/repositories/productoRepo';

const UNIDADES = ['kg', 'litro', 'unidad', 'caja', 'saco', 'docena', 'metro'];

export default function NuevoProducto() {
  const router = useRouter();
  const [nombre, setNombre] = useState('');
  const [categoria, setCategoria] = useState('');
  const [categorias, setCategorias] = useState<string[]>([]);
  const [modalCategoria, setModalCategoria] = useState(false);
  const [unidad, setUnidad] = useState('kg');
  const [guardando, setGuardando] = useState(false);
  const [loading, setLoading] = useState(true);
  const [productos, setProductos] = useState<ProductoConStock[]>([]);

  const cargar = useCallback(async (mostrarError = true) => {
    try {
      const [productosData, categoriasData] = await Promise.all([
        listarCatalogo(),
        listarCategorias(),
      ]);
      setProductos(productosData);
      setCategorias(categoriasData);
      setCategoria((actual) =>
        actual && categoriasData.includes(actual) ? actual : (categoriasData[0] ?? '')
      );
      return true;
    } catch (e: any) {
      if (mostrarError) {
        Alert.alert('Error', e?.message ?? 'No se pudo cargar el catálogo.');
      }
      return false;
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      cargar();
    }, [cargar])
  );

  const agregarCategoria = (nombreCategoria: string) => {
    setCategorias((actuales) =>
      actuales.includes(nombreCategoria)
        ? actuales
        : [...actuales, nombreCategoria].sort((a, b) => a.localeCompare(b, 'es'))
    );
    setCategoria(nombreCategoria);
  };

  const guardar = async () => {
    if (!nombre.trim()) {
      Alert.alert('Falta el nombre', 'El nombre del producto es obligatorio.');
      return;
    }

    try {
      setGuardando(true);
      await registrarProducto({ nombre, categoria, unidadDefault: unidad });
    } catch (e: any) {
      Alert.alert('Error al guardar', e?.message ?? 'No se pudo crear el producto.');
      return;
    } finally {
      setGuardando(false);
    }

    setNombre('');
    setCategoria(categorias[0] ?? '');
    setUnidad('kg');

    const actualizado = await cargar(false);
    if (!actualizado) {
      Alert.alert(
        'Producto creado',
        'El producto se guardó, pero no se pudo actualizar la lista. Vuelve a abrir la pantalla para verlo.'
      );
    }
  };

  return (
    <TecladoSeguro>
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        <Text style={styles.title}>Nuevo producto</Text>
        <Text style={styles.subtitle}>
          El stock se calcula automáticamente con las compras, ventas y mermas.
        </Text>

        <Card style={styles.card}>
          <Input
            label="Nombre del producto *"
            value={nombre}
            onChangeText={setNombre}
            placeholder="Ej: Queso blanco"
          />
          <Select
            label="Categoría"
            value={categoria}
            options={categorias.map((item) => ({ label: item, value: item }))}
            onChange={setCategoria}
            placeholder="Selecciona una categoría"
            actionLabel="+ Categoría"
            onAction={() => setModalCategoria(true)}
            hint={categorias.length === 0 ? 'Crea la primera categoría.' : undefined}
          />
          <Select
            label="Unidad de medida"
            value={unidad}
            options={UNIDADES.map((item) => ({ label: item, value: item }))}
            onChange={setUnidad}
          />

          <Button
            label={guardando ? 'Guardando...' : 'Crear producto'}
            onPress={guardar}
            loading={guardando}
            style={{ marginTop: 14 }}
          />
        </Card>

        <SectionTitle title="Catálogo actual" />
        {loading ? (
          <ActivityIndicator color={COLORS.primary} style={{ marginTop: 20 }} />
        ) : productos.length === 0 ? (
          <Text style={styles.empty}>Todavía no hay productos.</Text>
        ) : (
          <Card style={styles.card}>
            {productos.map((producto, index) => (
              <View key={producto.id}>
                {index > 0 ? <Divider /> : null}
                <ListRow
                  title={producto.nombre}
                  subtitle={`${producto.categoria || 'Sin categoría'} · ${producto.unidadDefault}`}
                  rightText={`${producto.stock} ${producto.unidadDefault}`}
                  rightTone={producto.stock <= 0 ? 'danger' : 'success'}
                />
              </View>
            ))}
          </Card>
        )}

        <Badge label="El stock inicia en 0 hasta registrar una compra" tone="info" />
        <Button
          label="Volver"
          variant="outline"
          onPress={() => router.back()}
          style={{ marginTop: 16 }}
        />
        <View style={{ height: 30 }} />

        <ModalCategoria
          visible={modalCategoria}
          onClose={() => setModalCategoria(false)}
          onCreated={agregarCategoria}
        />
      </ScrollView>
    </TecladoSeguro>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: 20, paddingBottom: 60 },
  title: { fontSize: 24, fontWeight: '800', color: COLORS.primary },
  subtitle: { fontSize: 13, color: COLORS.textSecondary, marginTop: 4, lineHeight: 19 },
  card: { padding: 16, marginTop: 14 },
  label: { fontSize: 13, fontWeight: '700', color: COLORS.text, marginBottom: 8 },
  unitsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  unitChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.card,
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '600',
    overflow: 'hidden',
  },
  unitChipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
    color: '#FFFFFF',
  },
  empty: { fontSize: 13, color: COLORS.textMuted, fontStyle: 'italic' },
});
