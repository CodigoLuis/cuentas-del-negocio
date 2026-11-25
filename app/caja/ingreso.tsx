import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { requerirContexto, type ContextoNegocio } from '../../src/services/contextoService';
import { crearIngresoManual } from '../../src/services/cajaService';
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

export default function NuevoIngresoCaja() {
  const router = useRouter();
  const [contexto, setContexto] = useState<ContextoNegocio | null>(null);
  const [bolsillos, setBolsillos] = useState({ divisasUsd: 0, bancoVes: 0, efectivoVes: 0 });
  const [loading, setLoading] = useState(true);
  const [guardando, setGuardando] = useState(false);

  const [moneda, setMoneda] = useState<Moneda>('VES');
  const [ubicacion, setUbicacion] = useState<UbicacionCaja>('banco');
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
  const ubicacionActual: UbicacionCaja = moneda === 'USD' ? 'divisas' : ubicacion;
  const montoNum = parsearMonto(monto) ?? 0;
  const montoUsd = moneda === 'USD' ? montoNum : tasa > 0 ? montoNum / tasa : 0;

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

    const fechaIso = parsearFechaInput(fecha);
    if (!fechaIso) {
      setFechaError('Usa una fecha válida en formato AAAA-MM-DD.');
      Alert.alert('Fecha inválida', 'Corrige la fecha antes de registrar el ingreso.');
      return;
    }

    try {
      setGuardando(true);
      await crearIngresoManual({
        negocioId: contexto.negocio.id,
        monto: montoNum,
        moneda,
        ubicacion: ubicacionActual,
        fecha: fechaIso,
        nota,
      });
    } catch (e: any) {
      Alert.alert('Error al guardar', e?.message ?? 'No se pudo registrar el ingreso.');
      return;
    } finally {
      setGuardando(false);
    }

    setMonto('');
    setFecha(hoyFechaInput());
    setFechaError(null);
    setNota('');
    setMoneda('VES');
    setUbicacion('banco');
    await cargar();
    Alert.alert(
      'Ingreso registrado',
      'El dinero ya está disponible en el bolsillo y quedó registrado en la caja.',
      [
        { text: 'Registrar otro', style: 'default' },
        { text: 'Ver caja', onPress: () => router.replace('/caja/movimientos') },
      ]
    );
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
        <View style={styles.infoBox}>
          <Text style={styles.infoTitle}>Registrar dinero recibido</Text>
          <Text style={styles.infoText}>
            Úsalo cuando entre dinero que no viene de una factura: un cobro que habías olvidado, una
            transferencia recibida, un aporte o cualquier otro ingreso. El monto suma al bolsillo y
            queda en el historial de caja para que puedas comprar y llevar el control.
          </Text>
        </View>

        <Card style={styles.card}>
          <Select
            label="Moneda"
            value={moneda}
            options={[
              { label: 'Bolívares', value: 'VES', icon: '🇻🇪' },
              { label: 'Dólares', value: 'USD', icon: '💵' },
            ]}
            onChange={(valor) => {
              setMoneda(valor);
              if (valor === 'USD') setUbicacion('divisas');
              else if (ubicacion === 'divisas') setUbicacion('banco');
            }}
          />

          {moneda === 'VES' ? (
            <Select
              label="Bolsillo que recibe el dinero"
              value={ubicacion}
              options={[
                { label: 'Banco Bs', value: 'banco', icon: '🏦' },
                { label: 'Efectivo Bs', value: 'efectivo', icon: '💵' },
              ]}
              onChange={setUbicacion}
            />
          ) : (
            <Text style={styles.hint}>El dinero entrará al bolsillo de dólares.</Text>
          )}

          <Text style={styles.balanceHint}>
            Saldo actual:{' '}
            <NumeroDecimal
              valor={saldoBolsillo}
              decimales={2}
              prefijo={moneda === 'USD' ? '$' : 'Bs. '}
            />{' '}
            · <NumeroDecimal valor={tasa} decimales={4} prefijo="Tasa Bs. " />
          </Text>

          <Input
            label={
              moneda === 'USD'
                ? 'Monto recibido en dólares ($)'
                : 'Monto recibido en bolívares (Bs.)'
            }
            value={monto}
            onChangeText={setMonto}
            keyboardType="numeric"
            placeholder="0,00"
          />
          <Input
            label="Fecha del ingreso"
            value={fecha}
            onChangeText={(valor) => {
              setFecha(valor);
              setFechaError(null);
            }}
            placeholder="AAAA-MM-DD"
            error={fechaError}
            hint="Por defecto se carga la fecha de hoy. Puedes cambiarla."
          />
          <Input
            label="Motivo o nota (opcional)"
            value={nota}
            onChangeText={setNota}
            placeholder="Ej: transferencia que me debían"
            multiline
          />

          <View style={styles.summary}>
            <Text style={styles.summaryLabel}>EQUIVALENTE EN DÓLARES</Text>
            <NumeroDecimal valor={montoUsd} decimales={2} prefijo="$" style={styles.summaryValue} />
          </View>

          <Button
            label={guardando ? 'Guardando...' : 'Registrar ingreso'}
            variant="secondary"
            onPress={guardar}
            loading={guardando}
            disabled={montoNum <= 0}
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
  infoBox: {
    backgroundColor: COLORS.successBg,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#BFE6CD',
    marginBottom: 16,
  },
  infoTitle: { fontSize: 13, fontWeight: '800', color: COLORS.text },
  infoText: { fontSize: 12, color: COLORS.textSecondary, marginTop: 4, lineHeight: 18 },
  card: { padding: 16 },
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
    backgroundColor: COLORS.subtle,
    borderRadius: 10,
    padding: 12,
    marginBottom: 16,
  },
  summaryLabel: { fontSize: 10, fontWeight: '800', color: COLORS.textMuted, letterSpacing: 0.6 },
  summaryValue: { fontSize: 18, fontWeight: '800', color: COLORS.text, marginTop: 3 },
});
