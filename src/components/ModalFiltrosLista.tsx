import type { ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Button, COLORS } from './ui';

/**
 * Modal reutilizable para agrupar filtros de una lista sin ocupar
 * todo el encabezado de la pantalla.
 */
export function ModalFiltrosLista({
  visible,
  onClose,
  onLimpiar,
  children,
  activos = 0,
}: {
  visible: boolean;
  onClose: () => void;
  onLimpiar: () => void;
  children: ReactNode;
  activos?: number;
}) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.overlay}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cerrar filtros"
          style={styles.backdrop}
          onPress={onClose}
        />
        <View style={styles.sheet} accessibilityViewIsModal>
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Filtros</Text>
              <Text style={styles.subtitle}>
                {activos > 0
                  ? `${activos} ${activos === 1 ? 'filtro activo' : 'filtros activos'}`
                  : 'Sin filtros adicionales'}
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
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {children}
          </ScrollView>

          <View style={styles.actions}>
            <Button
              label="Limpiar"
              variant="outline"
              compact
              onPress={onLimpiar}
              style={{ flex: 1 }}
            />
            <Button label="Listo" compact onPress={onClose} style={{ flex: 1 }} />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'center', padding: 20 },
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
  title: { fontSize: 18, fontWeight: '800', color: COLORS.text },
  subtitle: { marginTop: 3, fontSize: 12, color: COLORS.textSecondary },
  close: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeText: { fontSize: 14, fontWeight: '700', color: COLORS.textSecondary },
  body: { maxHeight: 440, flexShrink: 1 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 12 },
});
