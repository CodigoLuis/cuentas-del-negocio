import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { listarEstados, registrarEstado } from '../../src/services/productoService';
import {
  Badge,
  Button,
  Card,
  COLORS,
  Divider,
  Input,
  ListRow,
  SectionTitle,
} from '../../src/components/ui';
import { TecladoSeguro } from '../../src/components/TecladoSeguro';
import type { EstadoProducto } from '../../src/db/repositories/productoRepo';

export default function NuevoEstado() {
  const router = useRouter();
  const [nombre, setNombre] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [loading, setLoading] = useState(true);
  const [estados, setEstados] = useState<EstadoProducto[]>([]);

  const cargar = useCallback(async (mostrarError = true) => {
    try {
      setEstados(await listarEstados());
      return true;
    } catch (e: any) {
      if (mostrarError) {
        Alert.alert('Error', e?.message ?? 'No se pudieron cargar los estados.');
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

  const guardar = async () => {
    if (!nombre.trim()) {
      Alert.alert('Falta el nombre', 'Escribe un nombre para el estado.');
      return;
    }

    try {
      setGuardando(true);
      await registrarEstado(nombre);
    } catch (e: any) {
      Alert.alert('Error al guardar', e?.message ?? 'No se pudo crear el estado.');
      return;
    } finally {
      setGuardando(false);
    }

    setNombre('');

    const actualizado = await cargar(false);
    if (!actualizado) {
      Alert.alert(
        'Estado creado',
        'El estado se guardó, pero no se pudo actualizar la lista. Vuelve a abrir la pantalla para verlo.'
      );
    }
  };

  return (
    <TecladoSeguro>
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        <Text style={styles.title}>Estados de producto</Text>
        <Text style={styles.subtitle}>
          Sirven para diferenciar calidades o presentaciones: limpio/a, sucio/a, verde, maduro/a,
          fresco/a, etc.
        </Text>

        <Card style={styles.card}>
          <Input
            label="Nombre del estado *"
            value={nombre}
            onChangeText={setNombre}
            placeholder="Ej: Verde, Maduro/a, Primera calidad"
          />
          <Button
            label={guardando ? 'Guardando...' : 'Crear estado'}
            onPress={guardar}
            loading={guardando}
          />
        </Card>

        <SectionTitle title="Estados actuales" />
        {loading ? (
          <ActivityIndicator color={COLORS.primary} style={{ marginTop: 20 }} />
        ) : estados.length === 0 ? (
          <Text style={styles.empty}>Todavía no hay estados registrados.</Text>
        ) : (
          <Card style={styles.card}>
            {estados.map((estado, index) => (
              <View key={estado.id}>
                {index > 0 ? <Divider /> : null}
                <ListRow
                  title={estado.nombre}
                  subtitle={estado.activo ? 'Disponible' : 'Inactivo'}
                  rightText={estado.activo ? 'Activo' : 'Inactivo'}
                  rightTone={estado.activo ? 'success' : 'muted'}
                />
              </View>
            ))}
          </Card>
        )}

        <Badge label="Los estados iniciales se crean con el negocio" tone="info" />
        <Button
          label="Volver"
          variant="outline"
          onPress={() => router.back()}
          style={{ marginTop: 16 }}
        />
        <View style={{ height: 30 }} />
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
  empty: { fontSize: 13, color: COLORS.textMuted, fontStyle: 'italic' },
});
