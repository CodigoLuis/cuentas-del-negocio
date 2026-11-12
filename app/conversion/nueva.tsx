import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { requerirContexto, type ContextoNegocio } from '../../src/services/contextoService';
import { crearConversion } from '../../src/services/conversionService';
import {
  obtenerBolsillos,
  type Moneda,
  type UbicacionCaja,
} from '../../src/db/repositories/cajaRepo';
import { Button, Card, COLORS, Input, SectionTitle, Select } from '../../src/components/ui';
import { NumeroDecimal } from '../../src/components/NumeroDecimal';
import { TecladoSeguro } from '../../src/components/TecladoSeguro';
import { hoyFechaInput, parsearFechaInput } from '../../src/lib/format';
import { parsearMonto } from '../../src/lib/numeros';

interface Bolsillo {
  key: string;
  label: string;
  icon: string;
  moneda: Moneda;
  ubicacion: UbicacionCaja;
}

const BOLSILLOS: Bolsillo[] = [
  { key: 'divisas', label: 'Dólares', icon: '💵', moneda: 'USD', ubicacion: 'divisas' },
  { key: 'banco', label: 'Banco Bs', icon: '🏦', moneda: 'VES', ubicacion: 'banco' },
  { key: 'efectivo', label: 'Efectivo Bs', icon: '💵', moneda: 'VES', ubicacion: 'efectivo' },
];

export default function NuevaConversion() {
  const router = useRouter();
  const [contexto, setContexto] = useState<ContextoNegocio | null>(null);
  const [bolsillos, setBolsillos] = useState({ divisasUsd: 0, bancoVes: 0, efectivoVes: 0 });
  const [loading, setLoading] = useState(true);
  const [guardando, setGuardando] = useState(false);

  const [origenKey, setOrigenKey] = useState('divisas');
  const [destinoKey, setDestinoKey] = useState('efectivo');
  const [montoEntrega, setMontoEntrega] = useState('');
  const [montoRecibe, setMontoRecibe] = useState('');
  const [nota, setNota] = useState('');
  const [fecha, setFecha] = useState(hoyFechaInput());
  const [fechaError, setFechaError] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    try {
      const ctx = await requerirContexto();
      setContexto(ctx);
      setBolsillos(await obtenerBolsillos(ctx.negocio.id));
    } catch (e: any) {
      Alert.alert('Error', e?.message ?? 'No se pudo cargar la caja.');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      cargar();
    }, [cargar])
  );

  const origen = BOLSILLOS.find((item) => item.key === origenKey) ?? BOLSILLOS[0];
  const destino = BOLSILLOS.find((item) => item.key === destinoKey) ?? BOLSILLOS[2];
  const tasa = Number(contexto?.tasa?.tasaBsUsd) || 0;

  const entregaNum = parsearMonto(montoEntrega) ?? 0;
  const recibeNum = parsearMonto(montoRecibe) ?? 0;

  const saldoOrigen =
    origen.ubicacion === 'divisas'
      ? bolsillos.divisasUsd
      : origen.ubicacion === 'banco'
        ? bolsillos.bancoVes
        : bolsillos.efectivoVes;

  const usdEntrega = origen.moneda === 'USD' ? entregaNum : tasa > 0 ? entregaNum / tasa : 0;
  const usdRecibe = destino.moneda === 'USD' ? recibeNum : tasa > 0 ? recibeNum / tasa : 0;
  const comision = Math.max(0, usdEntrega - usdRecibe);

  const esperado = useMemo(() => {
    if (!tasa || !entregaNum) return 0;
    return origen.moneda === 'USD' ? entregaNum * tasa : entregaNum / tasa;
  }, [entregaNum, origen.moneda, tasa]);

  const cambiarOrigen = (key: string) => {
    setOrigenKey(key);
    if (key === destinoKey) {
      const alternativa = BOLSILLOS.find((item) => item.key !== key);
      if (alternativa) setDestinoKey(alternativa.key);
    }
  };

  const cambiarDestino = (key: string) => {
    setDestinoKey(key);
    if (key === origenKey) {
      const alternativa = BOLSILLOS.find((item) => item.key !== key);
      if (alternativa) setOrigenKey(alternativa.key);
    }
  };

  const guardar = async () => {
    if (!contexto) return;
    if (entregaNum <= 0 || recibeNum <= 0) {
      Alert.alert('Montos inválidos', 'Escribe cuánto entregas y cuánto recibes.');
      return;
    }
    if (origen.moneda === destino.moneda) {
      Alert.alert(
        'Misma moneda',
        'Para mover dinero entre bolívares usa una transferencia, no una conversión.'
      );
      return;
    }
    const fechaIso = parsearFechaInput(fecha);
    if (!fechaIso) {
      setFechaError('Usa una fecha válida en formato AAAA-MM-DD.');
      Alert.alert('Fecha inválida', 'Corrige la fecha antes de guardar la conversión.');
      return;
    }

    try {
      setGuardando(true);
      await crearConversion({
        negocioId: contexto.negocio.id,
        monedaOrigen: origen.moneda,
        ubicacionOrigen: origen.ubicacion,
        monedaDestino: destino.moneda,
        ubicacionDestino: destino.ubicacion,
        montoEntrega: entregaNum,
        montoRecibe: recibeNum,
        nota,
        fecha: fechaIso,
      });
    } catch (e: any) {
      Alert.alert('Error al guardar', e?.message ?? 'No se pudo registrar la conversión.');
      return;
    } finally {
      setGuardando(false);
    }

    setMontoEntrega('');
    setMontoRecibe('');
    setNota('');
    setFecha(hoyFechaInput());
    setFechaError(null);
    setOrigenKey('divisas');
    setDestinoKey('efectivo');
    router.replace('/caja/movimientos');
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
        <Card style={styles.rateCard}>
          <Text style={styles.rateLabel}>TASA VIGENTE</Text>
          <NumeroDecimal
            valor={tasa}
            decimales={4}
            prefijo="Bs. "
            sufijo=" / $"
            style={styles.rateValue}
          />
          <Text style={styles.rateHint}>Referencia para calcular la comisión.</Text>
        </Card>

        <SectionTitle title="1. ¿Qué entregas?" />
        <Select
          label="Bolsillo de origen"
          value={origenKey}
          options={BOLSILLOS.map((item) => ({
            label: item.label,
            value: item.key,
            icon: item.icon,
          }))}
          onChange={cambiarOrigen}
        />
        <Text style={styles.balance}>
          Disponible:{' '}
          <NumeroDecimal
            valor={saldoOrigen}
            decimales={2}
            prefijo={origen.moneda === 'USD' ? '$' : 'Bs. '}
          />
        </Text>
        <Input
          label={`Monto a entregar (${origen.moneda})`}
          value={montoEntrega}
          onChangeText={setMontoEntrega}
          keyboardType="numeric"
          placeholder="0,00"
        />

        <SectionTitle title="2. ¿Qué recibes?" />
        <Select
          label="Bolsillo de destino"
          value={destinoKey}
          options={BOLSILLOS.map((item) => ({
            label: item.label,
            value: item.key,
            icon: item.icon,
          }))}
          onChange={cambiarDestino}
        />
        <Input
          label={`Monto a recibir (${destino.moneda})`}
          value={montoRecibe}
          onChangeText={setMontoRecibe}
          keyboardType="numeric"
          placeholder="0,00"
        />
        <Input
          label="Fecha de la conversión"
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
          placeholder="Ej: Cambio con el señor Pedro"
        />

        <Card style={styles.summaryCard}>
          <Text style={styles.summaryTitle}>Resumen del cambio</Text>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Entregas</Text>
            <NumeroDecimal
              valor={entregaNum}
              decimales={2}
              prefijo={origen.moneda === 'USD' ? '$' : 'Bs. '}
              style={styles.summaryValue}
            />
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Recibes</Text>
            <NumeroDecimal
              valor={recibeNum}
              decimales={2}
              prefijo={destino.moneda === 'USD' ? '$' : 'Bs. '}
              style={styles.summaryValue}
            />
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Equivalente esperado</Text>
            <NumeroDecimal
              valor={esperado}
              decimales={2}
              prefijo={destino.moneda === 'USD' ? '$' : 'Bs. '}
              style={styles.summaryMuted}
            />
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Comisión / diferencia</Text>
            <NumeroDecimal
              valor={comision}
              decimales={2}
              prefijo="$"
              style={[styles.summaryValue, { color: COLORS.danger }]}
            />
          </View>
        </Card>

        <Button
          label={guardando ? 'Guardando...' : 'Registrar conversión'}
          onPress={guardar}
          loading={guardando}
        />
        <View style={{ height: 30 }} />
      </ScrollView>
    </TecladoSeguro>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: 20, paddingBottom: 60 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.bg },
  rateCard: { padding: 16, backgroundColor: COLORS.primary },
  rateLabel: { fontSize: 10, fontWeight: '800', color: '#B9D7EA', letterSpacing: 0.8 },
  rateValue: { fontSize: 24, fontWeight: '800', color: '#FFFFFF', marginTop: 4 },
  rateHint: { fontSize: 11, color: '#B9D7EA', marginTop: 4 },
  chipsRow: { flexDirection: 'row', flexWrap: 'wrap' },
  balance: { fontSize: 12, color: COLORS.textSecondary, marginBottom: 10 },
  summaryCard: { padding: 16, marginTop: 8, marginBottom: 16 },
  summaryTitle: { fontSize: 15, fontWeight: '800', color: COLORS.text, marginBottom: 8 },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 5,
  },
  summaryLabel: { fontSize: 13, color: COLORS.textSecondary },
  summaryValue: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  summaryMuted: { fontSize: 13, color: COLORS.textMuted },
  summaryDivider: { height: 1, backgroundColor: COLORS.border, marginVertical: 6 },
});
