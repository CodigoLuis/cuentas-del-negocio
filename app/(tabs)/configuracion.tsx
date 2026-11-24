import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { requerirContexto } from '../../src/services/contextoService';
import { actualizarNegocio } from '../../src/db/repositories/negocioRepo';
import { guardarPin, verificarPin } from '../../src/services/pinService';
import { useAppStore } from '../../src/store/useAppStore';
import { Button, Card, COLORS, Input, SectionTitle } from '../../src/components/ui';
import { TecladoSeguro } from '../../src/components/TecladoSeguro';
import { ModalRangoExcel } from '../../src/components/ModalRangoExcel';
import { exportarReporteCompletoExcel } from '../../src/services/reporteCompletoService';
import type { RangoExportacion } from '../../src/lib/rangoFechas';

export default function Configuracion() {
  const router = useRouter();
  const setContexto = useAppStore((state) => state.setContexto);
  const setDesbloqueado = useAppStore((state) => state.setDesbloqueado);

  const [loading, setLoading] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [negocioId, setNegocioId] = useState<number | null>(null);
  const [nombre, setNombre] = useState('');
  const [rif, setRif] = useState('');
  const [telefono, setTelefono] = useState('');
  const [direccion, setDireccion] = useState('');
  const [tasa, setTasa] = useState(0);

  const [pinActual, setPinActual] = useState('');
  const [pinNuevo, setPinNuevo] = useState('');
  const [pinConfirmacion, setPinConfirmacion] = useState('');
  const [cambiandoPin, setCambiandoPin] = useState(false);
  const [modalReporte, setModalReporte] = useState(false);
  const [compartiendoReporte, setCompartiendoReporte] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const contexto = await requerirContexto();
      setNegocioId(contexto.negocio.id);
      setNombre(contexto.negocio.nombreComercial);
      setRif(contexto.negocio.rif ?? '');
      setTelefono(contexto.negocio.telefonoContacto ?? '');
      setDireccion(contexto.negocio.direccionFiscal ?? '');
      setTasa(Number(contexto.tasa?.tasaBsUsd) || 0);
    } catch (e: any) {
      Alert.alert('Error', e?.message ?? 'No se pudo cargar la configuración.');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      cargar();
    }, [cargar])
  );

  const guardarDatos = async () => {
    if (!negocioId) return;
    if (!nombre.trim()) {
      Alert.alert('Error', 'El nombre del negocio es obligatorio.');
      return;
    }
    try {
      setGuardando(true);
      await actualizarNegocio(negocioId, {
        nombreComercial: nombre,
        rif,
        telefonoContacto: telefono,
        direccionFiscal: direccion,
      });
    } catch (e: any) {
      Alert.alert('Error', e?.message ?? 'No se pudieron guardar los datos.');
      return;
    } finally {
      setGuardando(false);
    }

    setContexto({
      negocioId,
      nombreNegocio: nombre.trim(),
      tasaActual: tasa,
      tasaId: null,
    });
    Alert.alert('Guardado', 'Los datos del negocio se actualizaron.');
  };

  const cambiarPin = async () => {
    if (pinNuevo.length < 4 || pinNuevo.length > 6) {
      Alert.alert('Error', 'El PIN nuevo debe tener entre 4 y 6 dígitos.');
      return;
    }
    if (pinNuevo !== pinConfirmacion) {
      Alert.alert('Error', 'La confirmación del PIN no coincide.');
      return;
    }
    try {
      setCambiandoPin(true);
      const actualValido = await verificarPin(pinActual);
      if (!actualValido) {
        Alert.alert('Error', 'El PIN actual no es correcto.');
        return;
      }
      await guardarPin(pinNuevo);
      setPinActual('');
      setPinNuevo('');
      setPinConfirmacion('');
      Alert.alert('Listo', 'El PIN se actualizó correctamente.');
    } catch (e: any) {
      Alert.alert('Error', e?.message ?? 'No se pudo cambiar el PIN.');
    } finally {
      setCambiandoPin(false);
    }
  };

  const compartirReporteCompleto = async (rango: RangoExportacion) => {
    try {
      setCompartiendoReporte(true);
      await exportarReporteCompletoExcel(rango);
    } catch (e: any) {
      Alert.alert('No se pudo generar el reporte', e?.message ?? 'Inténtalo de nuevo.');
    } finally {
      setCompartiendoReporte(false);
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
    <TecladoSeguro>
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        <Text style={styles.title}>Más</Text>
        <Text style={styles.subtitle}>Datos del negocio y seguridad</Text>

        <SectionTitle title="Datos del negocio" />
        <Card style={styles.card}>
          <Input label="Nombre comercial *" value={nombre} onChangeText={setNombre} />
          <Input label="RIF" value={rif} onChangeText={setRif} placeholder="J-12345678-9" />
          <Input
            label="Teléfono de contacto"
            value={telefono}
            onChangeText={setTelefono}
            keyboardType="phone-pad"
          />
          <Input label="Dirección fiscal" value={direccion} onChangeText={setDireccion} multiline />
          <Button
            label={guardando ? 'Guardando...' : 'Guardar datos'}
            onPress={guardarDatos}
            loading={guardando}
          />
        </Card>

        <SectionTitle title="Reportes" />
        <Card style={styles.card}>
          <Text style={styles.reportHint}>
            Exporta un Excel interno con ventas, compras, gastos, ingresos, personas, productos y
            resúmenes de ganancias y gastos por mes. Incluye costos de compra: no lo compartas con
            clientes.
          </Text>
          <Button
            label={compartiendoReporte ? 'Generando reporte...' : 'Exportar reporte completo'}
            onPress={() => setModalReporte(true)}
            loading={compartiendoReporte}
          />
        </Card>

        <SectionTitle title="Seguridad" />
        <Card style={styles.card}>
          <Input
            label="PIN actual"
            value={pinActual}
            onChangeText={setPinActual}
            keyboardType="numeric"
            secureTextEntry
            maxLength={6}
          />
          <Input
            label="PIN nuevo (4 a 6 dígitos)"
            value={pinNuevo}
            onChangeText={setPinNuevo}
            keyboardType="numeric"
            secureTextEntry
            maxLength={6}
          />
          <Input
            label="Confirmar PIN nuevo"
            value={pinConfirmacion}
            onChangeText={setPinConfirmacion}
            keyboardType="numeric"
            secureTextEntry
            maxLength={6}
          />
          <Button
            label={cambiandoPin ? 'Actualizando...' : 'Cambiar PIN'}
            variant="outline"
            onPress={cambiarPin}
            loading={cambiandoPin}
          />
        </Card>

        <Button
          label="Bloquear aplicación"
          variant="danger"
          onPress={() => {
            setDesbloqueado(false);
            router.replace('/pin');
          }}
          style={{ marginTop: 20 }}
        />

        <Text style={styles.footer}>
          Hecho para llevar las cuentas claras del negocio, incluso sin internet.
        </Text>
      </ScrollView>
      <ModalRangoExcel
        visible={modalReporte}
        tipo="reporte"
        onClose={() => setModalReporte(false)}
        onConfirm={compartirReporteCompleto}
      />
    </TecladoSeguro>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: 20, paddingBottom: 60 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.bg },
  title: { fontSize: 26, fontWeight: '800', color: COLORS.primary },
  subtitle: { fontSize: 13, color: COLORS.textSecondary, marginTop: 2 },
  card: { padding: 16 },
  reportHint: {
    fontSize: 12,
    color: COLORS.textSecondary,
    lineHeight: 18,
    marginBottom: 12,
  },
  footer: {
    fontSize: 11,
    color: COLORS.textMuted,
    textAlign: 'center',
    marginTop: 24,
    lineHeight: 17,
  },
});
