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
import { crearPagoConReferencias } from '../services/abonoService';
import { Button, COLORS, Input } from './ui';
import { NumeroDecimal } from './NumeroDecimal';
import { hoyFechaInput, parsearFechaInput, tasaParaInput } from '../lib/format';
import { parsearDecimal, parsearMonto } from '../lib/numeros';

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
 * Registra un solo monto pagado por transferencia o pago móvil, con una o
 * varias referencias bancarias asociadas a ese monto.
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
  const [monto, setMonto] = useState('');
  const [referencias, setReferencias] = useState<string[]>(['']);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  const reiniciar = () => {
    setFecha(hoyFechaInput());
    setTasa(tasaParaInput(tasaActual));
    setMonto('');
    setReferencias(['']);
    setError(null);
  };

  const tasaNum = parsearDecimal(tasa) ?? 0;

  const resumen = useMemo(() => {
    const montoNum = parsearMonto(monto) ?? 0;
    const montoBs = tasaNum > 0 ? Math.round(montoNum * tasaNum * 10000) / 10000 : 0;
    return {
      montoNum,
      montoBs,
      restante: Math.round((saldoUsd - montoNum) * 10000) / 10000,
    };
  }, [monto, saldoUsd, tasaNum]);

  const actualizarReferencia = (indice: number, valor: string) => {
    setReferencias((actuales) =>
      actuales.map((referencia, posicion) => (posicion === indice ? valor : referencia))
    );
    setError(null);
  };

  const agregarReferencia = () => {
    setReferencias((actuales) => [...actuales, '']);
    setError(null);
  };

  const quitarReferencia = (indice: number) => {
    setReferencias((actuales) => actuales.filter((_, posicion) => posicion !== indice));
    setError(null);
  };

  const guardar = async () => {
    setError(null);

    const fechaIso = parsearFechaInput(fecha);
    if (!fechaIso) {
      setError('Usa una fecha válida en formato AAAA-MM-DD.');
      return;
    }
    if (tasaNum <= 0) {
      setError('Escribe una tasa mayor a 0 para convertir el monto a bolívares.');
      return;
    }
    if (resumen.montoNum <= 0) {
      setError('Escribe un monto mayor a 0.');
      return;
    }
    if (resumen.montoNum > saldoUsd + 0.0001) {
      setError(`El monto supera el saldo pendiente ($${saldoUsd.toFixed(2)}).`);
      return;
    }

    const limpias = referencias.map((referencia) => referencia.trim()).filter(Boolean);
    if (limpias.length === 0) {
      setError('Agrega al menos una referencia.');
      return;
    }

    const vistas = new Set<string>();
    for (const referencia of limpias) {
      if (!/^(\d{4}|\d{6})$/.test(referencia)) {
        setError('Cada referencia debe tener 4 o 6 dígitos.');
        return;
      }
      if (vistas.has(referencia)) {
        setError(`La referencia ${referencia} está repetida.`);
        return;
      }
      vistas.add(referencia);
    }

    try {
      setGuardando(true);
      await crearPagoConReferencias(facturaId, resumen.montoNum, limpias, fechaIso, tasaNum);
      onSaved();
      onClose();
    } catch (e: any) {
      setError(e?.message ?? 'No se pudo registrar el pago.');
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
                  ? 'Transferencia o pago móvil al proveedor.'
                  : 'Transferencia o pago móvil recibido.'}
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
              <Text style={styles.noticeTitle}>Un monto, varias referencias</Text>
              <Text style={styles.noticeText}>
                Escribe el monto completo una sola vez. Abajo agregá los códigos de las operaciones
                asociadas a ese monto.
              </Text>
            </View>

            <Input
              label="Fecha del pago"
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
              hint="Se usa para mostrar el equivalente en bolívares."
            />
            <Input
              label="Monto del pago en dólares *"
              value={monto}
              onChangeText={(valor) => {
                setMonto(valor);
                setError(null);
              }}
              placeholder="0,00"
              keyboardType="numeric"
            />

            <View style={styles.bsBox}>
              <Text style={styles.bsLabel}>MONTO EN BOLÍVARES</Text>
              <NumeroDecimal
                valor={resumen.montoBs}
                decimales={2}
                prefijo="Bs. "
                style={styles.bsValue}
              />
              <Text style={styles.bsHint}>Calculado con la tasa del día indicada.</Text>
            </View>

            <Text style={styles.sectionLabel}>Referencias del pago</Text>
            <Text style={styles.sectionHint}>
              Códigos de transferencia o pago móvil. Podés agregar todas las que necesites.
            </Text>

            {referencias.map((referencia, indice) => (
              <View key={`ref-${indice}`} style={styles.refRow}>
                <Input
                  label={`Referencia ${indice + 1}`}
                  value={referencia}
                  onChangeText={(valor) => actualizarReferencia(indice, valor)}
                  placeholder="Últimos 4 o 6 dígitos"
                  keyboardType="numeric"
                  maxLength={6}
                  containerStyle={{ flex: 1, marginBottom: 0 }}
                />
                {referencias.length > 1 ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Quitar referencia ${indice + 1}`}
                    onPress={() => quitarReferencia(indice)}
                    style={styles.removeRef}
                  >
                    <Text style={styles.removeRefText}>✕</Text>
                  </Pressable>
                ) : null}
              </View>
            ))}

            <Button
              label="+ Agregar otra referencia"
              variant="outline"
              onPress={agregarReferencia}
              style={{ marginTop: 4 }}
            />

            <View style={styles.summary}>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Saldo actual</Text>
                <NumeroDecimal
                  valor={saldoUsd}
                  decimales={2}
                  prefijo="$"
                  style={styles.summaryValue}
                />
              </View>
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
              label={guardando ? 'Guardando...' : 'Registrar pago'}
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
  bsBox: {
    backgroundColor: COLORS.subtle,
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
  },
  bsLabel: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.7,
    color: COLORS.textMuted,
  },
  bsValue: { fontSize: 20, fontWeight: '800', color: COLORS.primary, marginTop: 3 },
  bsHint: { fontSize: 10.5, color: COLORS.textSecondary, marginTop: 3 },
  sectionLabel: { fontSize: 13, fontWeight: '800', color: COLORS.text, marginTop: 4 },
  sectionHint: {
    fontSize: 11,
    color: COLORS.textSecondary,
    marginTop: 2,
    marginBottom: 8,
    lineHeight: 16,
  },
  refRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    marginBottom: 8,
  },
  removeRef: {
    width: 32,
    height: 48,
    borderRadius: 8,
    backgroundColor: COLORS.dangerBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeRefText: { fontSize: 13, fontWeight: '800', color: COLORS.danger },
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
