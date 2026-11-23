import { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { crearPagosLote } from '../services/abonoService';
import { Button, COLORS, Input, Select } from './ui';
import { NumeroDecimal } from './NumeroDecimal';
import { hoyFechaInput, parsearFechaInput, tasaParaInput } from '../lib/format';
import { parsearDecimal, parsearMonto } from '../lib/numeros';
import type { MetodoPago } from '../db/repositories/abonoRepo';

const METODOS: { label: string; value: MetodoPago }[] = [
  { label: 'Pago móvil', value: 'pago_movil' },
  { label: 'Transferencia', value: 'banco' },
  { label: 'Efectivo Bs', value: 'efectivo' },
  { label: 'Efectivo USD', value: 'divisas' },
];

interface PagoFila {
  key: string;
  metodo: MetodoPago;
  monto: string;
  referencia: string;
}

let contadorFilas = 0;

function nuevaFila(metodo: MetodoPago = 'pago_movil'): PagoFila {
  contadorFilas += 1;
  return { key: `pago-${contadorFilas}`, metodo, monto: '', referencia: '' };
}

interface ModalPagosFacturaProps {
  visible: boolean;
  onClose: () => void;
  facturaId: number;
  saldoUsd: number;
  esCompra: boolean;
  tasaActual: number;
  onSaved: () => void;
}

/**
 * Carga varios pagos de una misma factura en una sola operación.
 * Todos los pagos del lote comparten la fecha y la tasa elegidas.
 */
export function ModalPagosFactura({
  visible,
  onClose,
  facturaId,
  saldoUsd,
  esCompra,
  tasaActual,
  onSaved,
}: ModalPagosFacturaProps) {
  const insets = useSafeAreaInsets();
  const [fecha, setFecha] = useState(hoyFechaInput());
  const [tasa, setTasa] = useState(tasaParaInput(tasaActual));
  const [nota, setNota] = useState('');
  const [filas, setFilas] = useState<PagoFila[]>([nuevaFila()]);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  const reiniciar = () => {
    setFecha(hoyFechaInput());
    setTasa(tasaParaInput(tasaActual));
    setNota('');
    setFilas([nuevaFila()]);
    setError(null);
  };

  const tasaNum = parsearDecimal(tasa) ?? 0;

  const resumen = useMemo(() => {
    let totalUsd = 0;
    let totalBs = 0;
    for (const fila of filas) {
      const monto = parsearMonto(fila.monto) ?? 0;
      if (fila.metodo === 'divisas') {
        totalUsd += monto;
      } else {
        totalBs += monto;
        if (tasaNum > 0) totalUsd += monto / tasaNum;
      }
    }
    return {
      totalUsd: Math.round(totalUsd * 10000) / 10000,
      totalBs: Math.round(totalBs * 10000) / 10000,
      restante: Math.round((saldoUsd - totalUsd) * 10000) / 10000,
    };
  }, [filas, saldoUsd, tasaNum]);

  const actualizarFila = (key: string, cambios: Partial<PagoFila>) => {
    setFilas((actuales) =>
      actuales.map((fila) => (fila.key === key ? { ...fila, ...cambios } : fila))
    );
    setError(null);
  };

  const guardar = async () => {
    setError(null);

    const fechaIso = parsearFechaInput(fecha);
    if (!fechaIso) {
      setError('Usa una fecha válida en formato AAAA-MM-DD.');
      return;
    }

    const pagos = [] as {
      metodo: MetodoPago;
      montoUsd: number;
      referencia: string | null;
    }[];

    for (let indice = 0; indice < filas.length; indice += 1) {
      const fila = filas[indice];
      const monto = parsearMonto(fila.monto) ?? 0;
      const esUsd = fila.metodo === 'divisas';

      if (monto <= 0) {
        setError(`El pago ${indice + 1} necesita un monto mayor a 0.`);
        return;
      }
      if (!esUsd && tasaNum <= 0) {
        setError('Escribe una tasa mayor a 0 para los pagos en bolívares.');
        return;
      }
      if (
        (fila.metodo === 'banco' || fila.metodo === 'pago_movil') &&
        !/^(\d{4}|\d{6})$/.test(fila.referencia.trim())
      ) {
        setError(`El pago ${indice + 1} necesita los últimos 4 o 6 dígitos de la referencia.`);
        return;
      }

      pagos.push({
        metodo: fila.metodo,
        montoUsd: esUsd ? monto : monto / tasaNum,
        referencia: fila.referencia.trim() || null,
      });
    }

    if (resumen.totalUsd > saldoUsd + 0.0001) {
      setError(
        `Los pagos suman $${resumen.totalUsd.toFixed(2)} y el saldo es $${saldoUsd.toFixed(2)}.`
      );
      return;
    }

    try {
      setGuardando(true);
      await crearPagosLote(facturaId, pagos, fechaIso, tasaNum);
      onSaved();
      onClose();
    } catch (e: any) {
      setError(e?.message ?? 'No se pudieron registrar los pagos.');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      onShow={reiniciar}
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
        <View
          style={[styles.sheet, { paddingBottom: Math.max(20, insets.bottom + 14) }]}
          accessibilityViewIsModal
        >
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Registrar varios pagos</Text>
              <Text style={styles.subtitle}>
                {esCompra
                  ? 'Pagos hechos al proveedor para esta compra.'
                  : 'Pagos recibidos para esta factura.'}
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

          <ScrollView
            style={styles.body}
            contentContainerStyle={styles.bodyContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.notice}>
              <Text style={styles.noticeTitle}>Tasa y fecha del lote</Text>
              <Text style={styles.noticeText}>
                Todos los pagos de este grupo se registrarán con la fecha y la tasa indicadas. Si
                hay pagos de otro día, cárgalos en un lote aparte.
              </Text>
            </View>

            <Input
              label="Fecha de los pagos"
              value={fecha}
              onChangeText={(valor) => {
                setFecha(valor);
                setError(null);
              }}
              placeholder="AAAA-MM-DD"
              keyboardType="numbers-and-punctuation"
            />
            <Input
              label="Tasa Bs/USD de ese día"
              value={tasa}
              onChangeText={(valor) => {
                setTasa(valor);
                setError(null);
              }}
              placeholder="Ej: 36,50"
              keyboardType="numeric"
              hint="Se usa para convertir los pagos hechos en bolívares."
            />

            {filas.map((fila, indice) => (
              <View key={fila.key} style={styles.pagoCard}>
                <View style={styles.pagoHeader}>
                  <Text style={styles.pagoTitle}>Pago {indice + 1}</Text>
                  {filas.length > 1 ? (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() =>
                        setFilas((actuales) => actuales.filter((actual) => actual.key !== fila.key))
                      }
                    >
                      <Text style={styles.removeText}>Quitar</Text>
                    </Pressable>
                  ) : null}
                </View>

                <Select
                  label="Método"
                  value={fila.metodo}
                  options={METODOS}
                  onChange={(metodo) =>
                    actualizarFila(fila.key, {
                      metodo,
                      referencia:
                        metodo === 'divisas' || metodo === 'efectivo' ? '' : fila.referencia,
                    })
                  }
                />
                <Input
                  label={fila.metodo === 'divisas' ? 'Monto en dólares' : 'Monto en bolívares'}
                  value={fila.monto}
                  onChangeText={(valor) => actualizarFila(fila.key, { monto: valor })}
                  placeholder="0,00"
                  keyboardType="numeric"
                />
                {fila.metodo === 'banco' || fila.metodo === 'pago_movil' ? (
                  <Input
                    label="Referencia"
                    value={fila.referencia}
                    onChangeText={(valor) => actualizarFila(fila.key, { referencia: valor })}
                    placeholder="Últimos 4 o 6 dígitos"
                    keyboardType="numeric"
                    maxLength={6}
                    hint="Código de la transferencia o pago móvil."
                  />
                ) : null}
              </View>
            ))}

            <Button
              label="+ Agregar otro pago"
              variant="outline"
              onPress={() => setFilas((actuales) => [...actuales, nuevaFila()])}
              style={{ marginTop: 4 }}
            />

            <Input
              label="Nota del lote (opcional)"
              value={nota}
              onChangeText={setNota}
              placeholder="Ej: pagos de la semana"
            />

            <View style={styles.summary}>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Total en dólares</Text>
                <NumeroDecimal
                  valor={resumen.totalUsd}
                  decimales={2}
                  prefijo="$"
                  style={styles.summaryValue}
                />
              </View>
              {resumen.totalBs > 0.0001 ? (
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>Total en bolívares</Text>
                  <NumeroDecimal
                    valor={resumen.totalBs}
                    decimales={2}
                    prefijo="Bs. "
                    style={styles.summaryValue}
                  />
                </View>
              ) : null}
              <View style={[styles.summaryRow, styles.summaryGrand]}>
                <Text style={styles.summaryLabel}>Quedaría pendiente</Text>
                <NumeroDecimal
                  valor={Math.max(0, resumen.restante)}
                  decimales={2}
                  prefijo="$"
                  style={[
                    styles.summaryValue,
                    { color: resumen.restante < -0.0001 ? COLORS.danger : COLORS.primary },
                  ]}
                />
              </View>
            </View>

            {error ? <Text style={styles.error}>{error}</Text> : null}
          </ScrollView>

          <View style={styles.actions}>
            <Button label="Cancelar" variant="outline" onPress={onClose} style={{ flex: 1 }} />
            <Button
              label={
                guardando
                  ? 'Guardando...'
                  : `Registrar ${filas.length} pago${filas.length === 1 ? '' : 's'}`
              }
              onPress={guardar}
              loading={guardando}
              style={{ flex: 1.4 }}
            />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  sheet: {
    backgroundColor: COLORS.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 18,
    maxHeight: '92%',
  },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 10 },
  title: { fontSize: 21, fontWeight: '800', color: COLORS.primary },
  subtitle: { fontSize: 12, color: COLORS.textSecondary, marginTop: 3, lineHeight: 17 },
  close: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeText: { fontSize: 14, fontWeight: '700', color: COLORS.textSecondary },
  body: { flexShrink: 1 },
  bodyContent: { paddingBottom: 12 },
  notice: {
    backgroundColor: COLORS.infoBg,
    borderRadius: 10,
    padding: 10,
    marginBottom: 12,
  },
  noticeTitle: { fontSize: 11, fontWeight: '800', color: COLORS.primary, marginBottom: 3 },
  noticeText: { fontSize: 11, color: COLORS.textSecondary, lineHeight: 16 },
  pagoCard: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
    backgroundColor: COLORS.bg,
  },
  pagoHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  pagoTitle: { fontSize: 13, fontWeight: '800', color: COLORS.text },
  removeText: { fontSize: 11, fontWeight: '700', color: COLORS.danger },
  summary: {
    backgroundColor: COLORS.subtle,
    borderRadius: 10,
    padding: 12,
    marginTop: 10,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 3,
  },
  summaryLabel: { fontSize: 12, color: COLORS.textSecondary },
  summaryValue: { fontSize: 13, fontWeight: '800', color: COLORS.text },
  summaryGrand: {
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    marginTop: 5,
    paddingTop: 7,
  },
  error: { fontSize: 12, color: COLORS.danger, marginTop: 10, lineHeight: 17 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 10 },
});
