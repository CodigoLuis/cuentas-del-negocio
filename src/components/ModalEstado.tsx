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
import { registrarEstado } from '../services/productoService';
import { Button, COLORS, Input } from './ui';
import type { EstadoProducto } from '../db/repositories/productoRepo';

interface ModalEstadoProps {
  visible: boolean;
  onClose: () => void;
  onCreated: (estado: EstadoProducto) => void;
}

/** Modal para crear un estado de producto sin salir de la pantalla de compra. */
export function ModalEstado({ visible, onClose, onCreated }: ModalEstadoProps) {
  const [nombre, setNombre] = useState('');
  const [guardando, setGuardando] = useState(false);

  const reiniciar = () => setNombre('');

  const guardar = async () => {
    if (!nombre.trim()) {
      Alert.alert('Falta el nombre', 'Escribe el nombre del estado.');
      return;
    }

    try {
      setGuardando(true);
      const creado = await registrarEstado(nombre);
      onCreated(creado);
      onClose();
    } catch (e: any) {
      Alert.alert('No se pudo crear el estado', e?.message ?? 'Inténtalo de nuevo.');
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
              <Text style={styles.title}>Nuevo estado</Text>
              <Text style={styles.subtitle}>
                Clasifica el producto: limpia, sucia, seleccionada, verde, maduro, etc.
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
            label={guardando ? 'Guardando...' : 'Crear estado'}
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
