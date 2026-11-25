import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { editarPersona, personaPorId, registrarPersona } from '../../src/services/personaService';
import {
  BackButton,
  Button,
  Card,
  COLORS,
  Input,
  SectionTitle,
  Select,
} from '../../src/components/ui';
import { TecladoSeguro } from '../../src/components/TecladoSeguro';

export default function ClienteForm() {
  const router = useRouter();
  const navigation = useNavigation();
  const params = useLocalSearchParams<{
    id?: string;
    tipo?: string;
    origen?: string;
    ts?: string;
  }>();
  const personaId = params.id ? Number(params.id) : null;
  const origen = params.origen;
  const ultimaClaveFormulario = useRef<string | undefined>(undefined);

  const [loading, setLoading] = useState(Boolean(personaId));
  const [guardando, setGuardando] = useState(false);
  const [nombre, setNombre] = useState('');
  const [documentoId, setDocumentoId] = useState('');
  const [telefono, setTelefono] = useState('');
  const [email, setEmail] = useState('');
  const [direccion, setDireccion] = useState('');
  const [esCliente, setEsCliente] = useState(params.tipo !== 'proveedor');
  const [esProveedor, setEsProveedor] = useState(params.tipo === 'proveedor');
  const tipoPersona = esCliente && esProveedor ? 'ambos' : esProveedor ? 'proveedor' : 'cliente';

  const cambiarTipoPersona = (tipo: string) => {
    setEsCliente(tipo !== 'proveedor');
    setEsProveedor(tipo !== 'cliente');
  };

  const volverAlOrigen = useCallback(() => {
    if (origen === 'compra') {
      router.replace('/compra/nueva');
      return;
    }
    if (origen === 'venta') {
      router.replace('/venta/nueva');
      return;
    }
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)/dashboard');
  }, [origen, router]);

  useFocusEffect(
    useCallback(() => {
      if (personaId) return;

      const clave = `${origen ?? ''}|${params.tipo ?? ''}|${params.ts ?? ''}`;
      if (ultimaClaveFormulario.current === clave) return;
      ultimaClaveFormulario.current = clave;

      setNombre('');
      setDocumentoId('');
      setTelefono('');
      setEmail('');
      setDireccion('');
      if (params.tipo === 'proveedor') {
        setEsCliente(false);
        setEsProveedor(true);
      } else if (params.tipo === 'cliente') {
        setEsCliente(true);
        setEsProveedor(false);
      }
    }, [origen, params.tipo, params.ts, personaId])
  );

  useEffect(() => {
    const titulo = personaId
      ? 'Editar persona'
      : origen
        ? params.tipo === 'proveedor'
          ? 'Nuevo proveedor'
          : 'Nuevo cliente'
        : 'Cliente / Proveedor';

    navigation.setOptions({
      title: titulo,
      headerLeft: personaId || origen ? () => <BackButton onPress={volverAlOrigen} /> : undefined,
    });
  }, [navigation, origen, params.tipo, personaId, volverAlOrigen]);

  useFocusEffect(
    useCallback(() => {
      if (!personaId) return;
      let activo = true;
      (async () => {
        try {
          const persona = await personaPorId(personaId);
          if (!persona || !activo) return;
          setNombre(persona.nombre);
          setDocumentoId(persona.documentoId ?? '');
          setTelefono(persona.telefono ?? '');
          setEmail(persona.email ?? '');
          setDireccion(persona.direccion ?? '');
          setEsCliente(persona.esCliente);
          setEsProveedor(persona.esProveedor);
        } catch (e: any) {
          Alert.alert('Error', e?.message ?? 'No se pudo cargar la persona.');
        } finally {
          if (activo) setLoading(false);
        }
      })();
      return () => {
        activo = false;
      };
    }, [personaId])
  );

  const guardar = async () => {
    if (!nombre.trim()) {
      Alert.alert('Falta el nombre', 'El nombre es obligatorio.');
      return;
    }
    if (!esCliente && !esProveedor) {
      Alert.alert('Falta el tipo', 'Marca Cliente, Proveedor o ambos.');
      return;
    }

    const datos = {
      nombre,
      documentoId,
      telefono,
      email,
      direccion,
      esCliente,
      esProveedor,
    };

    try {
      setGuardando(true);
      if (personaId) await editarPersona(personaId, datos);
      else await registrarPersona(datos);
    } catch (e: any) {
      Alert.alert('Error al guardar', e?.message ?? 'No se pudo guardar la persona.');
      return;
    } finally {
      setGuardando(false);
    }

    setNombre('');
    setDocumentoId('');
    setTelefono('');
    setEmail('');
    setDireccion('');
    setEsCliente(params.tipo !== 'proveedor');
    setEsProveedor(params.tipo === 'proveedor');
    volverAlOrigen();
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
        <Text style={styles.title}>{personaId ? 'Editar persona' : 'Nueva persona'}</Text>
        <Text style={styles.subtitle}>
          Solo el nombre es obligatorio. Puedes completar el resto cuando lo necesites.
        </Text>

        <SectionTitle title="Tipo" />
        <Select
          label="Tipo de persona"
          value={tipoPersona}
          options={[
            { label: 'Cliente', value: 'cliente', icon: '🛒' },
            { label: 'Proveedor', value: 'proveedor', icon: '🚚' },
            { label: 'Cliente y proveedor', value: 'ambos', icon: '🤝' },
          ]}
          onChange={cambiarTipoPersona}
          hint="Elige ambos si la persona te vende y también te compra."
        />

        <Card style={styles.card}>
          <Input
            label="Nombre *"
            value={nombre}
            onChangeText={setNombre}
            placeholder="Ej: José Martínez"
          />
          <Input
            label="Cédula / RIF"
            value={documentoId}
            onChangeText={setDocumentoId}
            placeholder="Ej: V-12345678"
          />
          <Input
            label="Teléfono"
            value={telefono}
            onChangeText={setTelefono}
            keyboardType="phone-pad"
            placeholder="Ej: 0414-1234567"
          />
          <Input
            label="Email"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            placeholder="Ej: cliente@correo.com"
          />
          <Input
            label="Dirección"
            value={direccion}
            onChangeText={setDireccion}
            placeholder="Ej: Calle Principal, local 3"
            multiline
          />

          <Button
            label={guardando ? 'Guardando...' : personaId ? 'Guardar cambios' : 'Registrar persona'}
            onPress={guardar}
            loading={guardando}
          />
        </Card>

        {personaId ? (
          <Button
            label="Volver"
            variant="outline"
            onPress={volverAlOrigen}
            style={{ marginTop: 12 }}
          />
        ) : null}
      </ScrollView>
    </TecladoSeguro>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: 20, paddingBottom: 60 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.bg },
  title: { fontSize: 24, fontWeight: '800', color: COLORS.primary },
  subtitle: { fontSize: 13, color: COLORS.textSecondary, marginTop: 4, lineHeight: 19 },
  chipsRow: { flexDirection: 'row', flexWrap: 'wrap' },
  hint: { fontSize: 12, color: COLORS.textMuted, marginBottom: 8 },
  card: { padding: 16, marginTop: 8 },
});
