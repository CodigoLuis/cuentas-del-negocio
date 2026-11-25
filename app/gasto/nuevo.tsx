import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { requerirContexto, type ContextoNegocio } from '../../src/services/contextoService';
import { crearGasto } from '../../src/services/gastoService';
import {
  obtenerBolsillos,
  type Moneda,
  type UbicacionCaja,
} from '../../src/db/repositories/cajaRepo';
import { Button, Card, COLORS, Input, Select } from '../../src/components/ui';
import { TecladoSeguro } from '../../src/components/TecladoSeguro';
import { NumeroDecimal } from '../../src/components/NumeroDecimal';
import { hoyFechaInput, parsearFechaInput } from '../../src/lib/format';
import { parsearMonto } from '../../src/lib/numeros';

const CATEGORIAS_OPERATIVAS = [
  'Combustible',
  'Peaje',
  'Mantenimiento',
  'Alimentación',
  'Transporte',
  'Servicios',
  'Otros',
];

const CATEGORIAS_PERSONALES = ['Comida', 'Salud', 'Casa', 'Transporte', 'Educación', 'Otros'];

export default function NuevoGasto() {
  const router = useRouter();
  const params = useLocalSearchParams<{ tipo?: string }>();
  const tipoInicial = params.tipo === 'personal' ? 'personal' : 'operativo';

  const [tipo, setTipo] = useState<'operativo' | 'personal'>(tipoInicial);
  const [contexto, setContexto] = useState<ContextoNegocio | null>(null);
  const [bolsillos, setBolsillos] = useState({ divisasUsd: 0, bancoVes: 0, efectivoVes: 0 });
  const [loading, setLoading] = useState(true);
  const [guardando, setGuardando] = useState(false);

  const [categoria, setCategoria] = useState(CATEGORIAS_OPERATIVAS[0]);
  const [moneda, setMoneda] = useState<Moneda>('VES');
  const [ubicacion, setUbicacion] = useState<UbicacionCaja>('efectivo');
  const [monto, setMonto] = useState('');
  const [fecha, setFecha] = useState(hoyFechaInput());
  const [fechaError, setFechaError] = useState<string | null>(null);
  const [nota, setNota] = useState('');

  const cargar = useCallback(async () => {
    try {
      const ctx = await requerirContexto();
      setContexto(ctx);
      const saldos = await obtenerBolsillos(ctx.negocio.id);
      setBolsillos(saldos);
    } catch (e: any) {
      Alert.alert('Error', e?.message ?? 'No se pudo cargar la información de caja.');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      cargar();
    }, [cargar])
  );

  const tasa = Number(contexto?.tasa?.tasaBsUsd) || 0;
  const montoNum = parsearMonto(monto) ?? 0;
  const montoUsd = moneda === 'USD' ? montoNum : tasa > 0 ? montoNum / tasa : 0;
  const montoBs = moneda === 'USD' ? montoNum * tasa : montoNum;

  const categorias = tipo === 'operativo' ? CATEGORIAS_OPERATIVAS : CATEGORIAS_PERSONALES;
  const categoriaActual = categorias.includes(categoria) ? categoria : categorias[0];
  const ubicacionActual: UbicacionCaja =
    moneda === 'USD' ? 'divisas' : ubicacion === 'divisas' ? 'efectivo' : ubicacion;

  const saldoBolsillo = useMemo(() => {
    if (moneda === 'USD') return bolsillos.divisasUsd;
    return ubicacionActual === 'banco' ? bolsillos.bancoVes : bolsillos.efectivoVes;
  }, [bolsillos, moneda, ubicacionActual]);

  const guardar = async () => {
    if (!contexto) return;
    if (montoNum <= 0) {
      Alert.alert('Monto inválido', 'Escribe un monto mayor a 0.');
      return;
    }
    if (!categoriaActual.trim()) {
      Alert.alert('Falta la categoría', 'Selecciona una categoría.');
      return;
    }
    const fechaIso = parsearFechaInput(fecha);
    if (!fechaIso) {
      setFechaError('Usa una fecha válida en formato AAAA-MM-DD.');
      Alert.alert('Fecha inválida', 'Corrige la fecha antes de guardar el gasto.');
      return;
    }

    try {
      setGuardando(true);
      await crearGasto({
        negocioId: contexto.negocio.id,
        tipo,
        fecha: fechaIso,
        categoria: categoriaActual,
        montoUsd,
        montoBs,
        moneda,
        ubicacionCaja: ubicacionActual,
        nota,
      });
    } catch (e: any) {
      Alert.alert('Error al guardar', e?.message ?? 'No se pudo registrar el gasto.');
      return;
    } finally {
      setGuardando(false);
    }

    setMonto('');
    setFecha(hoyFechaInput());
    setFechaError(null);
    setNota('');
    setCategoria(tipo === 'operativo' ? CATEGORIAS_OPERATIVAS[0] : CATEGORIAS_PERSONALES[0]);
    setMoneda('VES');
    setUbicacion('efectivo');
    await cargar();
    Alert.alert('Gasto registrado', 'El gasto se descontó de la caja y quedó guardado.', [
      { text: 'Registrar otro', style: 'default' },
      {
        text: 'Ver gastos',
        onPress: () => router.replace({ pathname: '/gasto/lista', params: { tipo } }),
      },
    ]);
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
        <Card style={styles.card}>
          <Select
            label="Tipo de gasto"
            value={tipo}
            options={[
              { label: 'Operativo', value: 'operativo', icon: '🏪' },
              { label: 'Personal', value: 'personal', icon: '👤' },
            ]}
            onChange={setTipo}
          />

          <View
            style={[
              styles.typeInfo,
              tipo === 'operativo' ? styles.typeInfoOperativo : styles.typeInfoPersonal,
            ]}
          >
            <Text style={styles.typeInfoTitle}>
              {tipo === 'operativo' ? 'Gasto operativo' : 'Gasto personal'}
            </Text>
            <Text style={styles.typeInfoText}>
              {tipo === 'operativo'
                ? 'Es un gasto necesario para que el negocio funcione (combustible, transporte, mantenimiento, servicios). Se descuenta de la ganancia del negocio.'
                : 'Es dinero que retiras del negocio para tus gastos personales (comida, salud, casa, educación). Reduce la caja, pero no se descuenta de la ganancia del negocio.'}
            </Text>
          </View>

          <Select
            label="Categoría"
            value={categoriaActual}
            options={categorias.map((item) => ({ label: item, value: item }))}
            onChange={setCategoria}
          />

          <Select
            label="Moneda"
            value={moneda}
            options={[
              { label: 'Bolívares', value: 'VES', icon: '🇻🇪' },
              { label: 'Dólares', value: 'USD', icon: '💵' },
            ]}
            onChange={setMoneda}
          />

          {moneda === 'VES' ? (
            <Select
              label="Bolsillo"
              value={ubicacionActual}
              options={[
                { label: 'Efectivo Bs', value: 'efectivo', icon: '💵' },
                { label: 'Banco Bs', value: 'banco', icon: '🏦' },
              ]}
              onChange={setUbicacion}
            />
          ) : (
            <Text style={styles.hint}>El gasto saldrá del bolsillo de dólares.</Text>
          )}

          <Text style={styles.balanceHint}>
            Disponible:{' '}
            <NumeroDecimal
              valor={saldoBolsillo}
              decimales={2}
              prefijo={moneda === 'USD' ? '$' : 'Bs. '}
            />{' '}
            · <NumeroDecimal valor={tasa} decimales={4} prefijo="Tasa Bs. " />
          </Text>

          <Input
            label={moneda === 'USD' ? 'Monto en dólares ($)' : 'Monto en bolívares (Bs.)'}
            value={monto}
            onChangeText={setMonto}
            keyboardType="numeric"
            placeholder="0,00"
          />
          <Input
            label="Fecha del gasto"
            value={fecha}
            onChangeText={(valor) => {
              setFecha(valor);
              setFechaError(null);
            }}
            placeholder="AAAA-MM-DD"
            hint="Por defecto se carga la fecha de hoy. Puedes cambiarla."
            error={fechaError}
          />
          <Input
            label="Nota (opcional)"
            value={nota}
            onChangeText={setNota}
            placeholder="Ej: Gasolina del camión"
            multiline
          />

          <View style={styles.summary}>
            <View>
              <Text style={styles.summaryLabel}>EQUIVALENTE</Text>
              <NumeroDecimal
                valor={montoUsd}
                decimales={2}
                prefijo="$"
                style={styles.summaryValue}
              />
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={styles.summaryLabel}>EN BOLÍVARES</Text>
              <NumeroDecimal
                valor={montoBs}
                decimales={2}
                prefijo="Bs. "
                style={styles.summaryValue}
              />
            </View>
          </View>

          <Button
            label={guardando ? 'Guardando...' : 'Registrar gasto'}
            variant={tipo === 'operativo' ? 'primary' : 'danger'}
            onPress={guardar}
            loading={guardando}
          />
        </Card>
      </ScrollView>
    </TecladoSeguro>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: 20, paddingBottom: 60 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.bg },
  card: { padding: 16 },
  typeInfo: {
    borderRadius: 10,
    padding: 12,
    marginBottom: 14,
    borderWidth: 1,
  },
  typeInfoOperativo: {
    backgroundColor: COLORS.infoBg,
    borderColor: '#D6E6F2',
  },
  typeInfoPersonal: {
    backgroundColor: COLORS.warningBg,
    borderColor: '#F5D9A8',
  },
  typeInfoTitle: { fontSize: 12, fontWeight: '800', color: COLORS.text, marginBottom: 3 },
  typeInfoText: { fontSize: 11, color: COLORS.textSecondary, lineHeight: 16 },
  chipsRow: { flexDirection: 'row', flexWrap: 'wrap' },
  hint: { fontSize: 12, color: COLORS.textSecondary, marginBottom: 8 },
  balanceHint: {
    fontSize: 12,
    color: COLORS.primary,
    backgroundColor: COLORS.infoBg,
    padding: 10,
    borderRadius: 8,
    marginBottom: 14,
  },
  summary: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: COLORS.subtle,
    borderRadius: 10,
    padding: 12,
    marginBottom: 16,
  },
  summaryLabel: { fontSize: 10, fontWeight: '800', color: COLORS.textMuted, letterSpacing: 0.6 },
  summaryValue: { fontSize: 16, fontWeight: '800', color: COLORS.text, marginTop: 3 },
});
