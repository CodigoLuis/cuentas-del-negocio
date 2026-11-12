import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';

/**
 * Contenedor común para formularios y modales.
 * En Android usa `height` para que el contenido se encoja al abrir el teclado
 * y las pantallas puedan desplazarse hasta el campo activo.
 */
export function TecladoSeguro({ children }: { children: ReactNode }) {
  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={0}
    >
      {children}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
});
