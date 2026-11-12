import { useCallback, useEffect, useRef, useState } from 'react';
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
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { existePin, guardarPin, verificarPin } from '../src/services/pinService';
import { obtenerContexto } from '../src/services/contextoService';
import { useAppStore } from '../src/store/useAppStore';
import { Button, Card, COLORS, Input } from '../src/components/ui';

const MAX_INTENTOS = 5;
const SEGUNDOS_BLOQUEO = 30;

export default function PantallaPin() {
  const router = useRouter();
  const params = useLocalSearchParams<{ recuperar?: string }>();
  const insets = useSafeAreaInsets();
  const setDesbloqueado = useAppStore((state) => state.setDesbloqueado);
  const [verificando, setVerificando] = useState(true);
  const [pin, setPin] = useState('');
  const [intentos, setIntentos] = useState(0);
  const [segundosBloqueo, setSegundosBloqueo] = useState(0);
  const [recuperando, setRecuperando] = useState(params.recuperar === '1');
  const [restableciendo, setRestableciendo] = useState(false);
  const [pinNuevo, setPinNuevo] = useState('');
  const [pinConfirmacion, setPinConfirmacion] = useState('');
  const [guardando, setGuardando] = useState(false);
  const ingresandoRef = useRef(false);
  const sesionIniciada = useRef(false);
  const toquesRecuperacion = useRef<number[]>([]);
  const [modalNuevoPin, setModalNuevoPin] = useState(false);
  const [pinRecuperacion, setPinRecuperacion] = useState('');
  const [pinRecuperacionConfirmacion, setPinRecuperacionConfirmacion] = useState('');
  const [guardandoRecuperacion, setGuardandoRecuperacion] = useState(false);

  // La pantalla puede reutilizarse al bloquear y volver a entrar. Sin este
  // reinicio, `sesionIniciada` queda en true y el botón Ingresar no responde.
  useFocusEffect(
    useCallback(() => {
      sesionIniciada.current = false;
      ingresandoRef.current = false;
    }, [])
  );

  useEffect(() => {
    let activo = true;
    (async () => {
      try {
        const contexto = await obtenerContexto();
        if (!activo) return;
        if (!contexto) {
          router.replace('/onboarding');
          return;
        }
        const tienePin = await existePin();
        if (!activo) return;
        if (!tienePin) setRestableciendo(true);
      } catch (error) {
        console.error('Error verificando PIN:', error);
      } finally {
        if (activo) setVerificando(false);
      }
    })();
    return () => {
      activo = false;
    };
  }, [router]);

  useEffect(() => {
    if (segundosBloqueo <= 0) return;

    const temporizador = setTimeout(() => {
      setSegundosBloqueo((segundos) => Math.max(0, segundos - 1));
    }, 1000);

    return () => clearTimeout(temporizador);
  }, [segundosBloqueo]);

  const bloqueado = segundosBloqueo > 0;
  const intentosMostrados = intentos >= MAX_INTENTOS ? 0 : intentos;

  const handleIngresar = async () => {
    if (sesionIniciada.current || ingresandoRef.current) return;
    if (bloqueado) return;
    if (!pin.trim()) return;
    if (pin.length < 4) {
      Alert.alert('PIN inválido', 'El PIN debe tener al menos 4 dígitos.');
      return;
    }

    ingresandoRef.current = true;
    try {
      const esValido = await verificarPin(pin);
      if (esValido) {
        sesionIniciada.current = true;
        setIntentos(0);
        setPin('');
        setDesbloqueado(true);
        router.replace('/dashboard');
        return;
      }

      const intentosBase = intentos >= MAX_INTENTOS ? 0 : intentos;
      const nuevosIntentos = intentosBase + 1;
      setIntentos(nuevosIntentos);
      setPin('');

      if (nuevosIntentos >= MAX_INTENTOS) {
        setSegundosBloqueo(SEGUNDOS_BLOQUEO);
        Alert.alert(
          'Acceso bloqueado',
          `Demasiados intentos fallidos. Espera ${SEGUNDOS_BLOQUEO} segundos.`
        );
      } else {
        Alert.alert('PIN incorrecto', `Intento ${nuevosIntentos} de ${MAX_INTENTOS}.`);
      }
    } catch (error: any) {
      Alert.alert('Error', error?.message ?? 'No se pudo verificar el PIN.');
    } finally {
      ingresandoRef.current = false;
    }
  };

  const registrarToqueCamion = () => {
    const ahora = Date.now();
    const recientes = toquesRecuperacion.current.filter((toque) => ahora - toque <= 10_000);
    recientes.push(ahora);
    toquesRecuperacion.current = recientes;

    if (recientes.length >= 8) {
      toquesRecuperacion.current = [];
      setPinRecuperacion('');
      setPinRecuperacionConfirmacion('');
      setModalNuevoPin(true);
    }
  };

  const guardarPinRecuperacion = async () => {
    if (pinRecuperacion.length < 4 || pinRecuperacion.length > 6) {
      Alert.alert('PIN inválido', 'El PIN debe tener entre 4 y 6 dígitos.');
      return;
    }
    if (pinRecuperacion !== pinRecuperacionConfirmacion) {
      Alert.alert('PIN no coincide', 'La confirmación no coincide con el PIN nuevo.');
      return;
    }

    try {
      setGuardandoRecuperacion(true);
      await guardarPin(pinRecuperacion);
      setModalNuevoPin(false);
      setRecuperando(false);
      setPinRecuperacion('');
      setPinRecuperacionConfirmacion('');
      setDesbloqueado(true);
      router.replace('/dashboard');
    } catch (error: any) {
      Alert.alert('Error', error?.message ?? 'No se pudo guardar el PIN.');
    } finally {
      setGuardandoRecuperacion(false);
    }
  };

  const guardarNuevoPin = async () => {
    if (pinNuevo.length < 4 || pinNuevo.length > 6) {
      Alert.alert('PIN inválido', 'El PIN debe tener entre 4 y 6 dígitos.');
      return;
    }
    if (pinNuevo !== pinConfirmacion) {
      Alert.alert('PIN no coincide', 'La confirmación no coincide con el PIN nuevo.');
      return;
    }

    try {
      setGuardando(true);
      await guardarPin(pinNuevo);
      setPinNuevo('');
      setPinConfirmacion('');
      setDesbloqueado(true);
      Alert.alert('PIN actualizado', 'Ya puedes entrar con tu nuevo PIN.', [
        { text: 'Entrar', onPress: () => router.replace('/dashboard') },
      ]);
    } catch (error: any) {
      Alert.alert('Error', error?.message ?? 'No se pudo guardar el PIN.');
    } finally {
      setGuardando(false);
    }
  };

  if (verificando) {
    return (
      <View style={styles.center}>
        <StatusBar style="dark" hidden={false} />
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  if (recuperando) {
    return (
      <View style={styles.recoveryContainer}>
        <StatusBar style="dark" hidden={false} />
        <Pressable
          onPress={() => {
            toquesRecuperacion.current = [];
            setRecuperando(false);
          }}
          style={[styles.recoveryBack, { top: insets.top + 16 }]}
          accessibilityRole="button"
          accessibilityLabel="Volver"
          hitSlop={8}
        >
          <Text style={styles.recoveryBackText}>‹</Text>
        </Pressable>
        <Pressable
          onPress={registrarToqueCamion}
          style={styles.truckButton}
          accessibilityRole="button"
          accessibilityLabel="Camión"
        >
          <Text style={styles.recoveryTruck}>🚚</Text>
        </Pressable>

        <Modal
          visible={modalNuevoPin}
          transparent
          animationType="fade"
          onRequestClose={() => setModalNuevoPin(false)}
          statusBarTranslucent
        >
          <KeyboardAvoidingView
            style={styles.modalOverlay}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          >
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={() => setModalNuevoPin(false)}
              accessibilityRole="button"
              accessibilityLabel="Cerrar"
            />
            <View style={styles.modalCard}>
              <Text style={styles.modalTitle}>Nuevo PIN</Text>
              <Input
                label="PIN nuevo (4 a 6 dígitos)"
                value={pinRecuperacion}
                onChangeText={setPinRecuperacion}
                keyboardType="numeric"
                secureTextEntry
                maxLength={6}
                placeholder="••••"
                autoFocus
              />
              <Input
                label="Confirmar PIN nuevo"
                value={pinRecuperacionConfirmacion}
                onChangeText={setPinRecuperacionConfirmacion}
                keyboardType="numeric"
                secureTextEntry
                maxLength={6}
                placeholder="••••"
              />
              <Button
                label={guardandoRecuperacion ? 'Guardando...' : 'Guardar PIN y entrar'}
                onPress={guardarPinRecuperacion}
                loading={guardandoRecuperacion}
              />
              <Button
                label="Cancelar"
                variant="ghost"
                onPress={() => setModalNuevoPin(false)}
                style={{ marginTop: 4 }}
              />
            </View>
          </KeyboardAvoidingView>
        </Modal>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={0}
    >
      <StatusBar style="dark" hidden={false} />
      <ScrollView
        style={styles.container}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 40 }]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.hero}>
          <Text style={styles.heroIcon}>{restableciendo ? '🔑' : '🚛'}</Text>
          <Text style={styles.title}>
            {restableciendo ? 'Crea un PIN nuevo' : 'Cuentas del Negocio'}
          </Text>
          <Text style={styles.subtitle}>
            {restableciendo
              ? 'Tu información sigue intacta. Solo cambiamos la clave de acceso.'
              : 'Ingresa tu PIN para abrir el panel del negocio.'}
          </Text>
        </View>

        {restableciendo ? (
          <Card style={styles.card}>
            <Input
              label="PIN nuevo (4 a 6 dígitos)"
              value={pinNuevo}
              onChangeText={setPinNuevo}
              keyboardType="numeric"
              secureTextEntry
              maxLength={6}
              placeholder="••••"
              autoFocus
            />
            <Input
              label="Confirmar PIN nuevo"
              value={pinConfirmacion}
              onChangeText={setPinConfirmacion}
              keyboardType="numeric"
              secureTextEntry
              maxLength={6}
              placeholder="••••"
            />
            <Button
              label={guardando ? 'Guardando...' : 'Guardar PIN y entrar'}
              onPress={guardarNuevoPin}
              loading={guardando}
            />
          </Card>
        ) : (
          <Card style={styles.card}>
            <Input
              label="PIN de acceso"
              value={pin}
              onChangeText={setPin}
              keyboardType="numeric"
              secureTextEntry
              maxLength={6}
              placeholder="••••"
              autoFocus
              editable={!bloqueado}
            />
            {bloqueado ? (
              <Text style={styles.lockText}>
                Demasiados intentos. Espera {segundosBloqueo} segundos.
              </Text>
            ) : intentosMostrados > 0 ? (
              <Text style={styles.attemptText}>
                Intentos fallidos: {intentosMostrados} de {MAX_INTENTOS}.
              </Text>
            ) : null}

            <Button
              label="Ingresar"
              onPress={handleIngresar}
              disabled={bloqueado}
              loading={false}
            />
            <Button
              label="Olvidé mi PIN"
              variant="ghost"
              onPress={() => {
                toquesRecuperacion.current = [];
                setRecuperando(true);
              }}
              style={{ marginTop: 6 }}
            />
          </Card>
        )}

        <Text style={styles.footer}>Los datos se guardan únicamente en este dispositivo.</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { flexGrow: 1, justifyContent: 'center', padding: 24, paddingBottom: 40 },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.bg,
  },
  hero: { alignItems: 'center', marginBottom: 20 },
  heroIcon: { fontSize: 52, marginBottom: 10 },
  title: { fontSize: 26, fontWeight: '800', color: COLORS.primary, textAlign: 'center' },
  subtitle: {
    fontSize: 13,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 19,
  },
  card: { padding: 18 },
  recoveryContainer: { flex: 1, backgroundColor: '#FFFFFF' },
  recoveryBack: {
    position: 'absolute',
    top: 44,
    left: 20,
    zIndex: 2,
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recoveryBackText: {
    fontSize: 34,
    lineHeight: 36,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  truckButton: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  recoveryTruck: { fontSize: 64 },
  modalOverlay: {
    flex: 1,
    justifyContent: 'center',
    padding: 24,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 18,
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.primary,
    marginBottom: 12,
  },
  lockText: {
    fontSize: 12,
    color: COLORS.danger,
    fontWeight: '700',
    marginBottom: 10,
  },
  attemptText: {
    fontSize: 12,
    color: COLORS.accent,
    fontWeight: '700',
    marginBottom: 10,
  },
  footer: {
    fontSize: 11,
    color: COLORS.textMuted,
    textAlign: 'center',
    marginTop: 18,
  },
});
