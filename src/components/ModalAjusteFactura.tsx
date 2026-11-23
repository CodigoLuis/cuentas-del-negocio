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
import { aplicarDescuentoFactura, type DestinoDevolucion } from '../services/ajusteService';
import { Button, COLORS, Input, Select } from './ui';
import { NumeroDecimal } from './NumeroDecimal';
import { hoyFechaInput, parsearFechaInput } from '../lib/format';
import { parsearMonto } from '../lib/numeros';

const DEVOLUCIONES: { label: string; value: DestinoDevolucion }[] = [
  { label: 'No devolver', value: 'ninguna' },
  { label: 'Efectivo USD', value: 'efectivo_usd' },
  { label: 'Efectivo Bs', value: 'efectivo_bs' },
  { label: 'Transferencia Bs', value: 'banco_bs' },
];

interface ModalAjusteFacturaProps {
  visible: boolean;
  onClose: () => void;
  facturaId: number;
  totalUsd: number;
  pagadoUsd: number;
  onSaved: () => void;
}

/**
 * Descuento posterior a la factura por mercancía mala o un arreglo con el
 * cliente. Reduce el total y la ganancia; si ya pagó de más, permite devolver.
 */
export function ModalAjusteFactura({
  visible,
  onClose,
  facturaId,
  totalUsd,
  pagadoUsd,
  onSaved,
}: ModalAjusteFacturaProps) {
  const insets = useSafeAreaInsets();
  const [monto, setMonto] = useState('');
  const [motivo, setMotivo] = useState('');
  const [fecha, setFecha] = useState(hoyFechaInput());
  const [devolucion, setDevolucion] = useState<DestinoDevolucion>('ninguna');
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  const reiniciar = () => {
    setMonto('');
    setMotivo('');
    setFecha(hoyFechaInput());
    setDevolucion('ninguna');
    setError(null);
  };

  const resumen = useMemo(() => {
    const descuento = Math.min(Math.max(0, parsearMonto(monto) ?? 0), totalUsd);
    const nuevoTotal = Math.max(0, Math.round((totalUsd - descuento) * 10000) / 10000);
    const nuevoSaldo = Math.max(0, Math.round((nuevoTotal - pagadoUsd) * 10000) / 10000);
    const sobrepago = Math.max(0, Math.round((pagadoUsd - nuevoTotal) * 10000) / 10000);
    return { descuento, nuevoTotal, nuevoSaldo, sobrepago };
  }, [monto, pagadoUsd, totalUsd]);

  const guardar = async () => {
    setError(null);
    const descuento = parsearMonto(monto) ?? 0;

    if (descuento <= 0) {
      setError('Escribe un descuento mayor a 0.');
      return;
    }
    if (descuento > totalUsd + 0.0001) {
      setError('El descuento no puede superar el total de la factura.');
      return;
    }
    if (!motivo.trim()) {
      setError('Escribe el motivo del ajuste.');
      return;
    }

    const fechaIso = parsearFechaInput(fecha);
    if (!fechaIso) {
      setError('Usa una fecha válida en formato AAAA-MM-DD.');
      return;
    }

    try {
      setGuardando(true);
      await aplicarDescuentoFactura({
        facturaId,
        montoUsd: descuento,
        motivo,
        fecha: fechaIso,
        devolucion,
      });
      onSaved();
      onClose();
    } catch (e: any) {
      setError(e?.message ?? 'No se pudo aplicar el ajuste.');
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
              <Text style={styles.title}>Ajustar factura</Text>
              <Text style={styles.subtitle}>
                Descuento por mercancía mala o un arreglo con el cliente.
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
              <Text style={styles.noticeTitle}>Cómo funciona</Text>
              <Text style={styles.noticeText}>
                El descuento baja el total y la ganancia de esta factura. Si todavía debe, se reduce
                la deuda. Si ya pagó, podés registrar la devolución. No se crea saldo a favor.
              </Text>
            </View>

            <Input
              label="Descuento en dólares *"
              value={monto}
              onChangeText={(valor) => {
                setMonto(valor);
                setError(null);
              }}
              placeholder="0,00"
              keyboardType="numeric"
            />
            <Input
              label="Motivo *"
              value={motivo}
              onChangeText={(valor) => {
                setMotivo(valor);
                setError(null);
              }}
              placeholder="Ej: 15 kg de zanahoria salieron dañados"
              multiline
            />
            <Input
              label="Fecha del ajuste"
              value={fecha}
              onChangeText={(valor) => {
                setFecha(valor);
                setError(null);
              }}
              placeholder="AAAA-MM-DD"
              keyboardType="numbers-and-punctuation"
            />

            <View style={styles.summary}>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Total actual</Text>
                <NumeroDecimal
                  valor={totalUsd}
                  decimales={2}
                  prefijo="$"
                  style={styles.summaryValue}
                />
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Ya pagado</Text>
                <NumeroDecimal
                  valor={pagadoUsd}
                  decimales={2}
                  prefijo="$"
                  style={styles.summaryValue}
                />
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Nuevo total</Text>
                <NumeroDecimal
                  valor={resumen.nuevoTotal}
                  decimales={2}
                  prefijo="$"
                  style={styles.summaryValue}
                />
              </View>
              <View style={[styles.summaryRow, styles.summaryGrand]}>
                <Text style={styles.summaryLabel}>
                  {resumen.sobrepago > 0.0001 ? 'Devolución' : 'Quedaría pendiente'}
                </Text>
                <NumeroDecimal
                  valor={resumen.sobrepago > 0.0001 ? resumen.sobrepago : resumen.nuevoSaldo}
                  decimales={2}
                  prefijo="$"
                  style={[
                    styles.summaryValue,
                    {
                      color: resumen.sobrepago > 0.0001 ? COLORS.accent : COLORS.primary,
                    },
                  ]}
                />
              </View>
            </View>

            {resumen.sobrepago > 0.0001 ? (
              <Select
                label="¿Cómo se devuelve la diferencia?"
                value={devolucion}
                options={DEVOLUCIONES}
                onChange={setDevolucion}
                hint="Si el cliente deja el dinero, elegí “No devolver” y anotalo en el motivo."
              />
            ) : null}

            {error ? <Text style={styles.error}>{error}</Text> : null}
          </ScrollView>

          <View style={styles.actions}>
            <Button label="Cancelar" variant="outline" onPress={onClose} style={{ flex: 1 }} />
            <Button
              label={guardando ? 'Aplicando...' : 'Aplicar descuento'}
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
  summary: {
    backgroundColor: COLORS.subtle,
    borderRadius: 10,
    padding: 12,
    marginTop: 6,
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
