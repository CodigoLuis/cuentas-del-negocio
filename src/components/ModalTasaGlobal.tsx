import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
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
import { useRouter } from 'expo-router';
import { requerirContexto } from '../services/contextoService';
import { crearTasa } from '../services/tasaService';
import { useAppStore } from '../store/useAppStore';
import { Button, COLORS, Input } from './ui';
import { formatearTasa, tasaParaInput } from '../lib/format';
import { parsearDecimal } from '../lib/numeros';
import type { TasaRegistrada } from '../db/repositories/tasaRepo';

interface ModalTasaGlobalProps {
  visible: boolean;
  onClose: () => void;
  /** Se ejecuta después de guardar la tasa y actualizar el contexto global. */
  onUpdated?: (tasa: TasaRegistrada) => void;
}

/**
 * Modal para actualizar la tasa global desde cualquier pantalla.
 * No modifica la tasa propia de una venta o compra ya iniciada.
 */
export function ModalTasaGlobal({ visible, onClose, onUpdated }: ModalTasaGlobalProps) {
  const router = useRouter();
  const setContexto = useAppStore((state) => state.setContexto);
  const [tasaVigente, setTasaVigente] = useState(0);
  const [tasa, setTasa] = useState('');
  const [nota, setNota] = useState('');
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);

  const cargar = useCallback(async () => {
    try {
      setCargando(true);
      const contexto = await requerirContexto();
      const actual = Number(contexto.tasa?.tasaBsUsd) || 0;
      setTasaVigente(actual);
      setTasa(tasaParaInput(actual));
      setNota('');
    } catch (e: any) {
      Alert.alert('Error', e?.message ?? 'No se pudo cargar la tasa.');
    } finally {
      setCargando(false);
    }
  }, []);

  const guardar = async () => {
    const valor = parsearDecimal(tasa);
    if (!valor || valor <= 0) {
      Alert.alert('Tasa inválida', 'Escribe una tasa mayor a 0. Usa coma para decimales.');
      return;
    }

    try {
      setGuardando(true);
      const nueva = await crearTasa(valor, nota.trim() || undefined);
      const contexto = await requerirContexto();
      setContexto({
        negocioId: contexto.negocio.id,
        nombreNegocio: contexto.negocio.nombreComercial,
        tasaActual: Number(contexto.tasa?.tasaBsUsd) || 0,
        tasaId: contexto.tasa?.id ?? null,
      });
      onUpdated?.(nueva);
      onClose();
    } catch (e: any) {
      Alert.alert('No se pudo guardar la tasa', e?.message ?? 'Inténtalo de nuevo.');
    } finally {
      setGuardando(false);
    }
  };

  const verHistorial = () => {
    onClose();
    router.push('/tasa/nueva');
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      onShow={cargar}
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
              <Text style={styles.title}>Actualizar tasa global</Text>
              <Text style={styles.subtitle}>
                {tasaVigente > 0
                  ? `Tasa vigente: Bs. ${formatearTasa(tasaVigente)} / $`
                  : 'Sin tasa registrada'}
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

          {cargando ? (
            <View style={styles.loading}>
              <ActivityIndicator size="small" color={COLORS.primary} />
            </View>
          ) : (
            <ScrollView
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              style={styles.body}
            >
              <Input
                label="Nueva tasa (Bs por dólar)"
                value={tasa}
                onChangeText={setTasa}
                keyboardType="numeric"
                placeholder="Ej: 36,50"
                hint="Solo cambia la tasa global. Las facturas guardadas conservan la suya."
                autoFocus
              />
              <Input
                label="Nota (opcional)"
                value={nota}
                onChangeText={setNota}
                placeholder="Ej: Tasa del Banco Central"
              />
              <Button
                label={guardando ? 'Guardando...' : 'Guardar tasa'}
                onPress={guardar}
                loading={guardando}
              />
              <Pressable
                accessibilityRole="button"
                onPress={verHistorial}
                style={styles.link}
                hitSlop={6}
              >
                <Text style={styles.linkText}>Ver historial de tasas ›</Text>
              </Pressable>
            </ScrollView>
          )}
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
  body: {
    flexShrink: 1,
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
    maxHeight: '92%',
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
    marginBottom: 14,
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
  loading: {
    paddingVertical: 24,
    alignItems: 'center',
  },
  link: {
    marginTop: 12,
    alignItems: 'center',
  },
  linkText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.primary,
  },
});
