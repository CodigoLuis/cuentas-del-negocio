import { useMemo, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, COLORS } from './ui';
import { NumeroDecimal } from './NumeroDecimal';
import { formatearFecha, formatearNumero } from '../lib/format';
import {
  compartirEstadoCuentaPdf,
  compartirEstadoCuentaTexto,
  type FacturaEstadoCuenta,
  type PersonaEstadoCuenta,
} from '../services/estadoCuentaService';
import { totalesEstadoCuenta } from '../lib/estadoCuenta';

interface ModalEstadoCuentaProps {
  visible: boolean;
  onClose: () => void;
  persona: PersonaEstadoCuenta;
  facturas: FacturaEstadoCuenta[];
}

/** Permite elegir facturas y compartir un estado de cuenta por texto o PDF. */
export function ModalEstadoCuenta({ visible, onClose, persona, facturas }: ModalEstadoCuentaProps) {
  const insets = useSafeAreaInsets();
  const [seleccionadas, setSeleccionadas] = useState<Set<number>>(new Set());
  const [compartiendo, setCompartiendo] = useState<'texto' | 'pdf' | null>(null);

  const reiniciar = () => {
    const pendientes = facturas.filter((factura) => factura.saldoUsd > 0.0001);
    const iniciales = pendientes.length > 0 ? pendientes : facturas;
    setSeleccionadas(new Set(iniciales.map((factura) => factura.id)));
    setCompartiendo(null);
  };

  const elegidas = useMemo(
    () => facturas.filter((factura) => seleccionadas.has(factura.id)),
    [facturas, seleccionadas]
  );
  const totales = useMemo(() => totalesEstadoCuenta(elegidas), [elegidas]);

  const alternar = (id: number) => {
    setSeleccionadas((actuales) => {
      const copia = new Set(actuales);
      if (copia.has(id)) copia.delete(id);
      else copia.add(id);
      return copia;
    });
  };

  const seleccionarTodas = () => {
    setSeleccionadas(new Set(facturas.map((factura) => factura.id)));
  };

  const limpiar = () => setSeleccionadas(new Set());

  const compartir = async (modo: 'texto' | 'pdf') => {
    if (elegidas.length === 0) {
      Alert.alert('Sin facturas', 'Selecciona al menos una factura para compartir.');
      return;
    }

    try {
      setCompartiendo(modo);
      if (modo === 'texto') {
        await compartirEstadoCuentaTexto(persona, elegidas);
      } else {
        await compartirEstadoCuentaPdf(persona, elegidas);
      }
      onClose();
    } catch (e: any) {
      Alert.alert(
        modo === 'pdf' ? 'No se pudo generar el PDF' : 'No se pudo compartir',
        e?.message ?? 'Inténtalo de nuevo.'
      );
    } finally {
      setCompartiendo(null);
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
      <View style={styles.overlay}>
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
              <Text style={styles.title}>Estado de cuenta</Text>
              <Text style={styles.subtitle}>
                Elige las facturas que quieres enviar a {persona.nombre}.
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

          <View style={styles.selectActions}>
            <Pressable onPress={seleccionarTodas} accessibilityRole="button">
              <Text style={styles.link}>Seleccionar todas</Text>
            </Pressable>
            <Pressable onPress={limpiar} accessibilityRole="button">
              <Text style={styles.link}>Quitar todas</Text>
            </Pressable>
          </View>

          <ScrollView
            style={styles.body}
            contentContainerStyle={styles.bodyContent}
            showsVerticalScrollIndicator={false}
          >
            {facturas.length === 0 ? (
              <Text style={styles.empty}>Esta persona no tiene facturas registradas.</Text>
            ) : (
              facturas.map((factura) => {
                const activa = seleccionadas.has(factura.id);
                const saldo = Number(factura.saldoUsd) || 0;
                return (
                  <Pressable
                    key={factura.id}
                    onPress={() => alternar(factura.id)}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: activa }}
                    style={[styles.facturaRow, activa ? styles.facturaRowActive : null]}
                  >
                    <View style={[styles.check, activa ? styles.checkActive : null]}>
                      {activa ? <Text style={styles.checkMark}>✓</Text> : null}
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.facturaTitle} numberOfLines={1}>
                        {factura.numeroFactura || `Factura #${factura.id}`}
                      </Text>
                      <Text style={styles.facturaMeta}>
                        {formatearFecha(factura.fechaEmision)} ·{' '}
                        {factura.tipo === 'compra' ? 'Compra' : 'Venta'}
                      </Text>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <NumeroDecimal
                        valor={Number(factura.totalUsd) || 0}
                        decimales={2}
                        prefijo="$"
                        style={styles.facturaTotal}
                      />
                      <Text
                        style={[
                          styles.facturaSaldo,
                          { color: saldo > 0.0001 ? COLORS.accent : COLORS.secondary },
                        ]}
                      >
                        {saldo > 0.0001
                          ? `Deuda $${formatearNumero(saldo, 2)}`
                          : 'Pagada'}
                      </Text>
                    </View>
                  </Pressable>
                );
              })
            )}
          </ScrollView>

          <View style={styles.summary}>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Seleccionadas</Text>
              <Text style={styles.summaryValue}>{elegidas.length}</Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Total</Text>
              <NumeroDecimal
                valor={totales.totalUsd}
                decimales={2}
                prefijo="$"
                style={styles.summaryValue}
              />
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Saldo pendiente</Text>
              <NumeroDecimal
                valor={totales.saldoUsd}
                decimales={2}
                prefijo="$"
                style={[styles.summaryValue, { color: COLORS.accent }]}
              />
            </View>
          </View>

          <View style={styles.actions}>
            <Button
              label="Compartir texto"
              variant="outline"
              onPress={() => compartir('texto')}
              loading={compartiendo === 'texto'}
              style={{ flex: 1 }}
            />
            <Button
              label="Compartir PDF"
              onPress={() => compartir('pdf')}
              loading={compartiendo === 'pdf'}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </View>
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
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 8 },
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
  selectActions: {
    flexDirection: 'row',
    gap: 18,
    marginBottom: 6,
    marginTop: 4,
  },
  link: { fontSize: 12, fontWeight: '700', color: COLORS.primary },
  body: { flexShrink: 1 },
  bodyContent: { paddingBottom: 8 },
  empty: { fontSize: 13, color: COLORS.textMuted, fontStyle: 'italic', paddingVertical: 12 },
  facturaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    padding: 10,
    marginBottom: 8,
    backgroundColor: COLORS.card,
  },
  facturaRowActive: { borderColor: COLORS.primary, backgroundColor: COLORS.infoBg },
  check: {
    width: 20,
    height: 20,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.card,
  },
  checkActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  checkMark: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  facturaTitle: { fontSize: 13, fontWeight: '800', color: COLORS.text },
  facturaMeta: { fontSize: 11, color: COLORS.textSecondary, marginTop: 2 },
  facturaTotal: { fontSize: 13, fontWeight: '800', color: COLORS.primary },
  facturaSaldo: { fontSize: 10, color: COLORS.textSecondary, marginTop: 2 },
  summary: {
    backgroundColor: COLORS.subtle,
    borderRadius: 10,
    padding: 10,
    marginTop: 6,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 2,
  },
  summaryLabel: { fontSize: 12, color: COLORS.textSecondary },
  summaryValue: { fontSize: 13, fontWeight: '800', color: COLORS.text },
  actions: { flexDirection: 'row', gap: 10, marginTop: 10 },
});
