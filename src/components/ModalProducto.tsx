import { useCallback, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { editarProducto, listarCategorias, registrarProducto } from '../services/productoService';
import { ModalCategoria } from './ModalCategoria';
import { Button, COLORS, Input, Select } from './ui';
import type { ProductoBase } from '../db/repositories/productoRepo';

const UNIDADES = ['kg', 'litro', 'unidad', 'caja', 'saco', 'docena', 'metro'];

interface ModalProductoProps {
  visible: boolean;
  onClose: () => void;
  onCreated: (producto: ProductoBase) => void;
  /** Categoría que debe quedar seleccionada al abrir el modal. */
  categoriaInicial?: string | null;
  /** Producto existente para editarlo. */
  producto?: ProductoBase | null;
}

/**
 * Modal para crear un producto sin salir de la pantalla de compra.
 * Permite elegir una categoría existente o crear una nueva.
 */
export function ModalProducto({
  visible,
  onClose,
  onCreated,
  categoriaInicial,
  producto,
}: ModalProductoProps) {
  const [nombre, setNombre] = useState('');
  const [categoria, setCategoria] = useState('');
  const [unidad, setUnidad] = useState('kg');
  const [categorias, setCategorias] = useState<string[]>([]);
  const [modalCategoria, setModalCategoria] = useState(false);
  const [guardando, setGuardando] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const lista = await listarCategorias();
      setCategorias(lista);
      setCategoria((actual) => {
        const preferida = producto?.categoria?.trim() || categoriaInicial;
        if (preferida && lista.includes(preferida)) return preferida;
        return actual && lista.includes(actual) ? actual : (lista[0] ?? '');
      });
    } catch (e: any) {
      Alert.alert('Error', e?.message ?? 'No se pudieron cargar las categorías.');
    }
  }, [categoriaInicial, producto?.categoria]);

  const reiniciar = () => {
    setNombre(producto?.nombre ?? '');
    setCategoria(producto?.categoria ?? '');
    setUnidad(producto?.unidadDefault?.trim() || 'kg');
    setModalCategoria(false);
    cargar();
  };

  const guardar = async () => {
    if (!nombre.trim()) {
      Alert.alert('Falta el nombre', 'El nombre del producto es obligatorio.');
      return;
    }

    try {
      setGuardando(true);
      const guardado = producto
        ? await editarProducto(producto.id, {
            nombre,
            categoria,
            unidadDefault: unidad,
          })
        : await registrarProducto({
            nombre,
            categoria,
            unidadDefault: unidad,
          });
      onCreated(guardado);
      onClose();
    } catch (e: any) {
      Alert.alert(
        producto ? 'No se pudo actualizar el producto' : 'No se pudo crear el producto',
        e?.message ?? 'Inténtalo de nuevo.'
      );
    } finally {
      setGuardando(false);
    }
  };

  const agregarCategoria = (nombreCategoria: string) => {
    setCategorias((actuales) =>
      actuales.includes(nombreCategoria)
        ? actuales
        : [...actuales, nombreCategoria].sort((a, b) => a.localeCompare(b, 'es'))
    );
    setCategoria(nombreCategoria);
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      onShow={reiniciar}
      statusBarTranslucent
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.overlay}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cerrar"
          style={styles.backdrop}
          onPress={onClose}
        />
        <View style={styles.sheet} accessibilityViewIsModal>
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{producto ? 'Editar producto' : 'Nuevo producto'}</Text>
              <Text style={styles.subtitle}>
                {producto
                  ? 'Actualiza el nombre, la categoría o la unidad de medida.'
                  : 'El stock inicia en 0 y se calcula con las compras, ventas y mermas.'}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cerrar"
              onPress={onClose}
              style={styles.close}
              hitSlop={8}
            >
              <Text style={styles.closeText}>✕</Text>
            </Pressable>
          </View>

          <ScrollView
            style={styles.body}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Input
              label="Nombre del producto *"
              value={nombre}
              onChangeText={setNombre}
              placeholder="Ej: Queso blanco"
              autoFocus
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
          </ScrollView>

          <Button
            label={guardando ? 'Guardando...' : producto ? 'Guardar cambios' : 'Crear producto'}
            onPress={guardar}
            loading={guardando}
          />

          <ModalCategoria
            visible={modalCategoria}
            onClose={() => setModalCategoria(false)}
            onCreated={agregarCategoria}
          />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    padding: 20,
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(15, 35, 50, 0.55)',
  },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 18,
    width: '100%',
    maxWidth: 480,
    maxHeight: '90%',
    alignSelf: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    marginBottom: 12,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.text,
  },
  subtitle: {
    marginTop: 3,
    fontSize: 12,
    color: COLORS.textSecondary,
    lineHeight: 17,
  },
  close: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  body: {
    maxHeight: 430,
    flexShrink: 1,
    marginBottom: 10,
  },
});
