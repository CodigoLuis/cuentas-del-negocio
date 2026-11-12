import { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { editarCategoria, registrarCategoria } from '../services/productoService';
import { Button, COLORS, Input } from './ui';
import type { CategoriaProducto } from '../db/repositories/productoRepo';

interface ModalCategoriaProps {
  visible: boolean;
  onClose: () => void;
  onCreated: (nombre: string) => void;
  categoria?: CategoriaProducto | null;
}

/** Modal para crear o editar una categoría de producto. */
export function ModalCategoria({ visible, onClose, onCreated, categoria }: ModalCategoriaProps) {
  const [nombre, setNombre] = useState('');
  const [guardando, setGuardando] = useState(false);

  const reiniciar = () => setNombre(categoria?.nombre ?? '');

  const guardar = async () => {
    if (!nombre.trim()) {
      Alert.alert('Falta el nombre', 'Escribe el nombre de la categoría.');
      return;
    }

    try {
      setGuardando(true);
      if (categoria) {
        const actualizada = await editarCategoria(categoria.id, nombre);
        onCreated(actualizada.nombre);
      } else {
        const creada = await registrarCategoria(nombre);
        onCreated(creada);
      }
      onClose();
    } catch (e: any) {
      Alert.alert(
        categoria ? 'No se pudo actualizar la categoría' : 'No se pudo crear la categoría',
        e?.message ?? 'Inténtalo de nuevo.'
      );
    } finally {
      setGuardando(false);
    }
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
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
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
              <Text style={styles.title}>{categoria ? 'Editar categoría' : 'Nueva categoría'}</Text>
              <Text style={styles.subtitle}>
                Agrupa productos para encontrarlos más rápido al comprar o vender.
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

          <Input
            label="Nombre de la categoría *"
            value={nombre}
            onChangeText={setNombre}
            placeholder="Ej: Congelados"
            autoFocus
          />

          <Button
            label={guardando ? 'Guardando...' : categoria ? 'Guardar cambios' : 'Crear categoría'}
            onPress={guardar}
            loading={guardando}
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
});
