import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import { obtenerDatosCobro, guardarDatosCobro } from '../../src/services/datosCobroService';
import { Button, Card, COLORS, Input, SectionTitle } from '../../src/components/ui';
import { formatearDatosCobro, type DatosCobro } from '../../src/lib/datosCobro';

const DATOS_VACIOS: DatosCobro = {
  pagoMovilBanco: '',
  pagoMovilTelefono: '',
  pagoMovilCedula: '',
  pagoMovilTitular: '',
  transferenciaBanco: '',
  transferenciaCuenta: '',
  transferenciaTitular: '',
  transferenciaDocumento: '',
};

export default function DatosCobroScreen() {
  const [datos, setDatos] = useState<DatosCobro>(DATOS_VACIOS);
  const [nombreNegocio, setNombreNegocio] = useState('');
  const [loading, setLoading] = useState(true);
  const [guardando, setGuardando] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const actuales = await obtenerDatosCobro();
      setNombreNegocio(actuales.nombreNegocio);
      setDatos({
        pagoMovilBanco: actuales.pagoMovilBanco,
        pagoMovilTelefono: actuales.pagoMovilTelefono,
        pagoMovilCedula: actuales.pagoMovilCedula,
        pagoMovilTitular: actuales.pagoMovilTitular,
        transferenciaBanco: actuales.transferenciaBanco,
        transferenciaCuenta: actuales.transferenciaCuenta,
        transferenciaTitular: actuales.transferenciaTitular,
        transferenciaDocumento: actuales.transferenciaDocumento,
      });
    } catch (e: any) {
      Alert.alert('Error', e?.message ?? 'No se pudieron cargar los datos de cobro.');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      cargar();
    }, [cargar])
  );

  const actualizar = (campo: keyof DatosCobro, valor: string) => {
    setDatos((actuales) => ({ ...actuales, [campo]: valor }));
  };

  const guardar = async () => {
    try {
      setGuardando(true);
      await guardarDatosCobro(datos);
      Alert.alert('Datos guardados', 'Tus datos de cobro quedaron actualizados.');
    } catch (e: any) {
      Alert.alert('No se pudieron guardar', e?.message ?? 'Inténtalo de nuevo.');
    } finally {
      setGuardando(false);
    }
  };

  const compartir = async () => {
    const mensaje = formatearDatosCobro(datos, nombreNegocio || 'Mi negocio');
    if (!mensaje) {
      Alert.alert('Sin datos', 'Agrega al menos un dato de pago móvil o transferencia.');
      return;
    }

    try {
      await Share.share({ message: mensaje, title: 'Datos de cobro' });
    } catch (e: any) {
      Alert.alert('No se pudo compartir', e?.message ?? 'Inténtalo de nuevo.');
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.hero}>
          <Text style={styles.heroIcon}>💳</Text>
          <Text style={styles.heroTitle}>Datos de cobro</Text>
          <Text style={styles.heroText}>
            Guárdalos una vez y compártelos por WhatsApp para que tus clientes te paguen rápido.
          </Text>
        </View>

        <SectionTitle title="Pago móvil" />
        <Card style={styles.card}>
          <Input
            label="Banco"
            value={datos.pagoMovilBanco}
            onChangeText={(valor) => actualizar('pagoMovilBanco', valor)}
            placeholder="Ej: Banco Ejemplo"
          />
          <Input
            label="Teléfono"
            value={datos.pagoMovilTelefono}
            onChangeText={(valor) => actualizar('pagoMovilTelefono', valor)}
            keyboardType="phone-pad"
            placeholder="Ej: 0414-1234567"
          />
          <Input
            label="Cédula o RIF"
            value={datos.pagoMovilCedula}
            onChangeText={(valor) => actualizar('pagoMovilCedula', valor)}
            placeholder="Ej: V-12345678"
          />
          <Input
            label="Titular"
            value={datos.pagoMovilTitular}
            onChangeText={(valor) => actualizar('pagoMovilTitular', valor)}
            placeholder="Ej: Ana Ejemplo"
          />
        </Card>

        <SectionTitle title="Transferencia" />
        <Card style={styles.card}>
          <Input
            label="Banco"
            value={datos.transferenciaBanco}
            onChangeText={(valor) => actualizar('transferenciaBanco', valor)}
            placeholder="Ej: Banco Ejemplo"
          />
          <Input
            label="Número de cuenta"
            value={datos.transferenciaCuenta}
            onChangeText={(valor) => actualizar('transferenciaCuenta', valor)}
            placeholder="Ej: 0134-0000-00-0000000000"
          />
          <Input
            label="Titular"
            value={datos.transferenciaTitular}
            onChangeText={(valor) => actualizar('transferenciaTitular', valor)}
            placeholder="Ej: Ana Ejemplo"
          />
          <Input
            label="Cédula o RIF"
            value={datos.transferenciaDocumento}
            onChangeText={(valor) => actualizar('transferenciaDocumento', valor)}
            placeholder="Ej: V-12345678"
          />
        </Card>

        <Button
          label={guardando ? 'Guardando...' : 'Guardar datos'}
          onPress={guardar}
          loading={guardando}
          style={{ marginTop: 8 }}
        />
        <Button
          label="Compartir datos"
          variant="outline"
          onPress={compartir}
          style={{ marginTop: 10 }}
        />
        <Text style={styles.footer}>
          Al compartir se abre el menú del teléfono. Puedes elegir WhatsApp, Telegram o cualquier
          otra aplicación.
        </Text>
        <View style={{ height: 30 }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: 20, paddingBottom: 60 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.bg },
  hero: {
    backgroundColor: COLORS.primaryDark,
    borderRadius: 20,
    padding: 22,
    alignItems: 'center',
    marginBottom: 8,
  },
  heroIcon: { fontSize: 38, marginBottom: 8 },
  heroTitle: { fontSize: 24, fontWeight: '800', color: '#FFFFFF' },
  heroText: {
    fontSize: 13,
    color: '#B9D7EA',
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 19,
  },
  card: { padding: 16 },
  footer: {
    fontSize: 11,
    color: COLORS.textMuted,
    textAlign: 'center',
    marginTop: 14,
    lineHeight: 17,
  },
});
