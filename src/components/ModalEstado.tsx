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
import { editarEstado, registrarEstado } from '../services/productoService';
import { Button, COLORS, Input } from './ui';
import type { EstadoProducto } from '../db/repositories/productoRepo';

interface ModalEstadoProps {
  visible: boolean;
  onClose: () => void;
  onCreated: (estado: EstadoProducto) => void;
  estado?: EstadoProducto | null;
}

/** Modal para crear o editar un estado de producto. */
export function ModalEstado({ visible, onClose, onCreated, estado }: ModalEstadoProps) {
  const [nombre, setNombre] = useState('');
  const [guardando, setGuardando] = useState(false);

  const reiniciar = () => setNombre(estado?.nombre ?? '');

  const guardar = async () => {
    if (!nombre.trim()) {
      Alert.alert('Falta el nombre', 'Escribe el nombre del estado.');
      return;
    }

    try {
      setGuardando(true);
      const guardado = estado
        ? await editarEstado(estado.id, nombre)
        : await registrarEstado(nombre);
      onCreated(guardado);
      onClose();
    } catch (e: any) {
      Alert.alert(
        estado ? 'No se pudo actualizar el estado' : 'No se pudo crear el estado',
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
              <Text style={styles.title}>{estado ? 'Editar estado' : 'Nuevo estado'}</Text>
              <Text style={styles.subtitle}>
                {estado
                  ? 'Cambia el nombre del estado. El historial se conserva.'
                  : 'Clasifica el producto: limpio/a, sucio/a, verde, maduro/a, fresco/a, etc.'}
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
            label="Nombre del estado *"
            value={nombre}
            onChangeText={setNombre}
            placeholder="Ej: Seleccionada"
            autoFocus
          />

          <Button
            label={guardando ? 'Guardando...' : estado ? 'Guardar cambios' : 'Crear estado'}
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
