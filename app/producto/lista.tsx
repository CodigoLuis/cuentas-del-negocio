import { useCallback, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { listarCatalogo, listarEstados } from '../../src/services/productoService';
import {
  Badge,
  Card,
  COLORS,
  Divider,
  EmptyState,
  ListRow,
  SectionTitle,
} from '../../src/components/ui';
import type { EstadoProducto, ProductoConStock } from '../../src/db/repositories/productoRepo';

export default function CatalogoProductos() {
  const router = useRouter();
  const [productos, setProductos] = useState<ProductoConStock[]>([]);
  const [estados, setEstados] = useState<EstadoProducto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    try {
      setError(null);
      const [catalogo, listaEstados] = await Promise.all([listarCatalogo(), listarEstados()]);
      setProductos(catalogo);
      setEstados(listaEstados);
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
      <Text style={styles.subtitle}>Productos, existencias y estados disponibles</Text>

      <SectionTitle
        title={`Productos (${productos.length})`}
        actionLabel="+ Producto"
        onAction={() => router.push('/producto/nuevo')}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {productos.length === 0 ? (
        <EmptyState
          icon="📦"
          title="Catálogo vacío"
          message="Registra tu primer producto para empezar a controlar el inventario."
          actionLabel="Crear producto"
          onAction={() => router.push('/producto/nuevo')}
        />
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

      <SectionTitle
        title="Estados de producto"
        actionLabel="+ Estado"
        onAction={() => router.push('/estado/nuevo')}
      />
      <Card style={styles.card}>
        <View style={styles.chipsRow}>
          {estados.length === 0 ? (
            <Text style={styles.emptyText}>No hay estados registrados.</Text>
          ) : (
            estados.map((estado) => <Badge key={estado.id} label={estado.nombre} tone="info" />)
          )}
        </View>
      </Card>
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
  chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  emptyText: { color: COLORS.textMuted, fontSize: 13, fontStyle: 'italic' },
  error: { color: COLORS.danger, marginBottom: 10 },
});
