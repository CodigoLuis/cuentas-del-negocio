import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { crearNegocioInicial } from '../src/services/onboardingService';
import { guardarPin } from '../src/services/pinService';
import { obtenerContexto } from '../src/services/contextoService';
import {
  restaurarCopiaBaseDatos,
  seleccionarCopiaBaseDatos,
  type CopiaSeleccionada,
} from '../src/services/backupService';
import { useAppStore } from '../src/store/useAppStore';
import { Button, Card, COLORS, Input, KeyValueRow, SectionTitle } from '../src/components/ui';
import { NumeroDecimal } from '../src/components/NumeroDecimal';
import { parsearDecimal, parsearMonto } from '../src/lib/numeros';

export default function Onboarding() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const setContexto = useAppStore((state) => state.setContexto);
  const setDesbloqueado = useAppStore((state) => state.setDesbloqueado);

  const [verificando, setVerificando] = useState(true);
  const [yaConfigurado, setYaConfigurado] = useState(false);
  const [nombreDueno, setNombreDueno] = useState('');
  const [nombreNegocio, setNombreNegocio] = useState('');
  const [capitalUsd, setCapitalUsd] = useState('');
  const [capitalBs, setCapitalBs] = useState('');
  const [capitalBanco, setCapitalBanco] = useState('');
  const [tasa, setTasa] = useState('');
  const [pin, setPin] = useState('');
  const [pinConfirmacion, setPinConfirmacion] = useState('');
  const [loading, setLoading] = useState(false);
  const [restaurando, setRestaurando] = useState(false);

  useEffect(() => {
    let activo = true;
    (async () => {
      try {
        const contexto = await obtenerContexto();
        if (activo && contexto) setYaConfigurado(true);
      } catch (error) {
        console.error('Error verificando negocio:', error);
      } finally {
        if (activo) setVerificando(false);
      }
    })();
    return () => {
      activo = false;
    };
  }, []);

  const capitalUsdNum = parsearMonto(capitalUsd) ?? 0;
  const capitalBsNum = parsearMonto(capitalBs) ?? 0;
  const capitalBancoNum = parsearMonto(capitalBanco) ?? 0;
  const tasaNum = parsearDecimal(tasa) ?? 0;

  const capitalTotalUsd = useMemo(
    () => capitalUsdNum + (tasaNum > 0 ? (capitalBsNum + capitalBancoNum) / tasaNum : 0),
    [capitalBancoNum, capitalBsNum, capitalUsdNum, tasaNum]
  );

  const ejecutarRestauracion = async (copia: CopiaSeleccionada) => {
    try {
      setRestaurando(true);
      await restaurarCopiaBaseDatos(copia);
      Alert.alert(
        'Restauración completada',
        'La copia se restauró correctamente. La app pedirá crear un PIN nuevo porque el PIN no se guarda dentro del respaldo.',
        [{ text: 'Continuar', onPress: () => router.replace('/') }]
      );
    } catch (error: any) {
      Alert.alert('No se pudo restaurar', error?.message ?? 'La copia no se pudo aplicar.');
    } finally {
      setRestaurando(false);
    }
  };

  const seleccionarParaRestaurar = async () => {
    try {
      const copia = await seleccionarCopiaBaseDatos();
      if (!copia) return;

      Alert.alert(
        'Restaurar copia',
        `Archivo: ${copia.nombre}\n\nSe reemplazarán todos los datos actuales por esta copia. ¿Deseas continuar?`,
        [
          { text: 'Cancelar', style: 'cancel' },
          {
            text: 'Sí, restaurar',
            style: 'destructive',
            onPress: () => {
              void ejecutarRestauracion(copia);
            },
          },
        ]
      );
    } catch (error: any) {
      Alert.alert('No se pudo abrir el selector', error?.message ?? 'Inténtalo de nuevo.');
    }
  };

  const handleGuardar = async () => {
    if (!nombreDueno.trim()) {
      Alert.alert('Falta el dueño', 'Escribe el nombre de la persona dueña del negocio.');
      return;
    }
    if (!nombreNegocio.trim()) {
      Alert.alert('Falta el negocio', 'Escribe el nombre comercial del negocio.');
      return;
    }
    if (!tasaNum || tasaNum <= 0) {
      Alert.alert('Tasa inválida', 'Escribe la tasa del día en bolívares por dólar.');
      return;
    }
    if (capitalUsdNum < 0 || capitalBsNum < 0 || capitalBancoNum < 0) {
      Alert.alert('Capital inválido', 'El capital no puede ser negativo.');
      return;
    }
    if (pin.length < 4 || pin.length > 6) {
      Alert.alert('PIN inválido', 'El PIN debe tener entre 4 y 6 dígitos.');
      return;
    }
    if (pin !== pinConfirmacion) {
      Alert.alert('PIN no coincide', 'La confirmación del PIN no coincide.');
      return;
    }

    setLoading(true);

    // Verificación final antes de tocar SecureStore o la base de datos.
    try {
      const contextoActual = await obtenerContexto();
      if (contextoActual) {
        setYaConfigurado(true);
        setLoading(false);
        return;
      }
    } catch (error: any) {
      Alert.alert(
        'No se pudo verificar el negocio',
        error?.message ?? 'Cierra la app y vuelve a intentarlo.'
      );
      setLoading(false);
      return;
    }

    // El PIN se guarda primero: si SecureStore falla, no se crea el negocio y
    // el usuario puede reintentar sin encontrar datos ya guardados.
    try {
      await guardarPin(pin);
    } catch (error: any) {
      Alert.alert(
        'No se pudo guardar el PIN',
        error?.message ?? 'Revisa el almacenamiento seguro del dispositivo e inténtalo de nuevo.'
      );
      setLoading(false);
      return;
    }

    let resultado: Awaited<ReturnType<typeof crearNegocioInicial>> | null = null;
    try {
      resultado = await crearNegocioInicial({
        nombreDueno,
        nombreNegocio,
        tasa: tasaNum,
        capitalUsd: capitalUsdNum,
        capitalBs: capitalBsNum,
        capitalBanco: capitalBancoNum,
      });
    } catch (error: any) {
      Alert.alert('Error al configurar', error?.message ?? 'No se pudo crear el negocio.');
      setLoading(false);
      return;
    }

    // Desde aquí el negocio ya está guardado: no se muestra un error de
    // guardado aunque falle una actualización visual posterior.
    if (!resultado) {
      setLoading(false);
      return;
    }

    setContexto({
      negocioId: resultado.negocio.id,
      nombreNegocio: resultado.negocio.nombreComercial,
      tasaActual: Number(resultado.tasa.tasaBsUsd),
      tasaId: resultado.tasa.id,
    });
    setDesbloqueado(true);
    setLoading(false);

    Alert.alert(
      '¡Todo listo!',
      'Tu negocio quedó configurado. Ya puedes registrar compras, ventas y gastos.',
      [{ text: 'Ir al panel', onPress: () => router.replace('/dashboard') }]
    );
  };

  if (verificando) {
    return (
      <View style={styles.center}>
        <StatusBar style="dark" hidden={false} />
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  if (yaConfigurado) {
    return (
      <View style={styles.center}>
        <StatusBar style="dark" hidden={false} />
        <Text style={styles.blockedIcon}>🏪</Text>
        <Text style={styles.blockedTitle}>Ya hay un negocio configurado</Text>
        <Text style={styles.blockedText}>
          Para evitar duplicar datos, la configuración inicial solo se puede ejecutar una vez.
        </Text>
        <Button label="Ir al ingreso" onPress={() => router.replace('/pin')} />
        <Button
          label="Recuperar acceso"
          variant="outline"
          onPress={() => router.replace('/pin?recuperar=1')}
          style={{ marginTop: 10 }}
        />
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
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + 20, paddingBottom: insets.bottom + 60 },
        ]}
      >
        <View style={styles.hero}>
          <Text style={styles.heroIcon}>🏪</Text>
          <Text style={styles.heroTitle}>Cuentas del Negocio</Text>
          <Text style={styles.heroText}>
            Configuremos lo básico. Todo queda guardado en tu teléfono, sin internet.
          </Text>
        </View>

        <SectionTitle title="1. El negocio" />
        <Card style={styles.card}>
          <Input
            label="Nombre del dueño *"
            value={nombreDueno}
            onChangeText={setNombreDueno}
            placeholder="Ej: Luis Pérez"
          />
          <Input
            label="Nombre comercial *"
            value={nombreNegocio}
            onChangeText={setNombreNegocio}
            placeholder="Ej: Distribuidora El Camión"
          />
        </Card>

        <SectionTitle title="2. Tasa y capital inicial" />
        <Card style={styles.card}>
          <Input
            label="Tasa del día (Bs por dólar) *"
            value={tasa}
            onChangeText={setTasa}
            keyboardType="numeric"
            placeholder="Ej: 36,50"
            hint="Puedes usar coma o punto decimal."
          />
          <Input
            label="Capital inicial en dólares ($)"
            value={capitalUsd}
            onChangeText={setCapitalUsd}
            keyboardType="numeric"
            placeholder="0,00"
          />
          <Input
            label="Capital inicial en bolívares (Bs.)"
            value={capitalBs}
            onChangeText={setCapitalBs}
            keyboardType="numeric"
            placeholder="0,00"
            hint="Se guardará en el bolsillo de efectivo Bs."
          />
          <Input
            label="Capital inicial en banco (Bs.)"
            value={capitalBanco}
            onChangeText={setCapitalBanco}
            keyboardType="numeric"
            placeholder="0,00"
            hint="Se guardará en el bolsillo Banco Bs para transferencias y pago móvil."
          />

          <View style={styles.summary}>
            <KeyValueRow
              label="Tasa registrada"
              value={<NumeroDecimal valor={tasaNum} decimales={4} prefijo="Bs. " sufijo=" / $" />}
            />
            <KeyValueRow
              label="Capital total estimado"
              value={<NumeroDecimal valor={capitalTotalUsd} decimales={2} prefijo="$" />}
              valueTone="success"
            />
          </View>
        </Card>

        <SectionTitle title="3. Seguridad" />
        <Card style={styles.card}>
          <Input
            label="PIN de acceso (4 a 6 dígitos) *"
            value={pin}
            onChangeText={setPin}
            keyboardType="numeric"
            secureTextEntry
            maxLength={6}
            placeholder="••••"
          />
          <Input
            label="Confirmar PIN *"
            value={pinConfirmacion}
            onChangeText={setPinConfirmacion}
            keyboardType="numeric"
            secureTextEntry
            maxLength={6}
            placeholder="••••"
          />
        </Card>

        <Button
          label={loading ? 'Configurando...' : 'Crear negocio y empezar'}
          onPress={handleGuardar}
          loading={loading}
          style={{ marginTop: 18 }}
        />
        <Button
          label={restaurando ? 'Restaurando copia...' : 'Restaurar copia de seguridad'}
          variant="outline"
          onPress={seleccionarParaRestaurar}
          loading={restaurando}
          style={{ marginTop: 10 }}
        />
        <Text style={styles.restoreHint}>
          ¿Cambiaste de teléfono? Restaura aquí tu archivo `.db`. El PIN no viene dentro de la
          copia, así que crearás uno nuevo.
        </Text>
        <Text style={styles.footer}>
          Si ya tienes un negocio, no vuelvas a ejecutar esta pantalla: usa la opción de recuperar
          acceso.
        </Text>
        <View style={{ height: 40 }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: 20, paddingBottom: 60 },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.bg,
    padding: 24,
  },
  hero: {
    backgroundColor: COLORS.primaryDark,
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    marginBottom: 8,
  },
  heroIcon: { fontSize: 40, marginBottom: 8 },
  heroTitle: { fontSize: 26, fontWeight: '800', color: '#FFFFFF' },
  heroText: {
    fontSize: 13,
    color: '#B9D7EA',
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 19,
  },
  card: { padding: 16 },
  summary: {
    backgroundColor: COLORS.subtle,
    borderRadius: 10,
    padding: 12,
    marginTop: 4,
  },
  footer: {
    fontSize: 11,
    color: COLORS.textMuted,
    textAlign: 'center',
    marginTop: 14,
    lineHeight: 17,
  },
  restoreHint: {
    fontSize: 11,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginTop: 10,
    lineHeight: 17,
  },
  blockedIcon: { fontSize: 44, marginBottom: 10 },
  blockedTitle: {
    fontSize: 21,
    fontWeight: '800',
    color: COLORS.primary,
    textAlign: 'center',
  },
  blockedText: {
    fontSize: 13,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginVertical: 12,
    lineHeight: 19,
  },
});
