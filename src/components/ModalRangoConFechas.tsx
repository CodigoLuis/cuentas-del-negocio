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
import { Button, COLORS, Input } from './ui';
import { ListaPaginadaFooter } from './ListaPaginadaFooter';
import { useListaVisible } from '../hooks/useListaVisible';
import { formatearFecha, formatearNumero } from '../lib/format';

export interface DiaOpcion {
  dia: string;
  compras: number;
  ventas: number;
  totalComprasUsd?: number;
  totalVentasUsd?: number;
}

interface ModalRangoConFechasProps {
  visible: boolean;
  fechas: DiaOpcion[];
  titulo: string;
  descripcion?: string;
  modo?: 'compras-ventas' | 'ventas';
  onClose: () => void;
  onApply: (desde: string, hasta: string) => void;
}

/**
 * Lista los días con movimiento y permite elegir un rango tocando
 * “Desde” y “Hasta”. Incluye búsqueda y bloques para listas grandes.
 */
export function ModalRangoConFechas({
  visible,
  fechas,
  titulo,
  descripcion,
  modo = 'compras-ventas',
  onClose,
  onApply,
}: ModalRangoConFechasProps) {
  const insets = useSafeAreaInsets();
  const [desde, setDesde] = useState<string | null>(null);
  const [hasta, setHasta] = useState<string | null>(null);
  const [busqueda, setBusqueda] = useState('');

  const reiniciar = () => {
    setDesde(null);
    setHasta(null);
    setBusqueda('');
  };

  const filtradas = useMemo(() => {
    const texto = busqueda.trim().toLowerCase();
    if (!texto) return fechas;
    return fechas.filter(
      (fecha) =>
        fecha.dia.includes(texto) || formatearFecha(fecha.dia).toLowerCase().includes(texto)
    );
  }, [busqueda, fechas]);

  const lista = useListaVisible(filtradas, {
    tamano: 50,
    resetKey: `${busqueda}|${visible}`,
  });

  const seleccionar = (dia: string, extremo: 'desde' | 'hasta') => {
    if (extremo === 'desde') {
      setDesde(dia);
      setHasta((actual) => (!actual || actual < dia ? dia : actual));
      return;
    }
    setHasta(dia);
    setDesde((actual) => (!actual || actual > dia ? dia : actual));
  };

  const aplicar = () => {
    if (!desde || !hasta) return;
    const inicio = desde <= hasta ? desde : hasta;
    const fin = desde <= hasta ? hasta : desde;
    onApply(inicio, fin);
    onClose();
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
          style={[styles.sheet, { paddingBottom: Math.max(18, insets.bottom + 12) }]}
          accessibilityViewIsModal
        >
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{titulo}</Text>
              {descripcion ? <Text style={styles.subtitle}>{descripcion}</Text> : null}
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

          <Input
            placeholder="Buscar fecha (AAAA-MM o día)..."
            value={busqueda}
            onChangeText={setBusqueda}
            containerStyle={{ marginBottom: 10 }}
          />

          <View style={styles.selectionInfo}>
            <Text style={styles.selectionText}>
              Desde: {desde ? formatearFecha(desde) : 'elige un día'}
            </Text>
            <Text style={styles.selectionText}>
              Hasta: {hasta ? formatearFecha(hasta) : 'elige un día'}
            </Text>
          </View>

          <ScrollView
            style={styles.body}
            contentContainerStyle={styles.bodyContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {filtradas.length === 0 ? (
              <Text style={styles.empty}>No hay fechas con movimientos para esa búsqueda.</Text>
            ) : (
              lista.recortados.map((fecha) => (
                <View key={fecha.dia} style={styles.dayRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.dayTitle}>{formatearFecha(fecha.dia)}</Text>
                    <Text style={styles.dayMeta}>
                      {modo === 'ventas'
                        ? `${fecha.ventas} ${fecha.ventas === 1 ? 'factura' : 'facturas'}`
                        : `${fecha.compras} compras · ${fecha.ventas} ventas`}
                    </Text>
                    {modo === 'compras-ventas' &&
                    (fecha.totalComprasUsd || fecha.totalVentasUsd) ? (
                      <Text style={styles.dayTotals}>
                        Compras ${formatearNumero(fecha.totalComprasUsd ?? 0, 2)} · Ventas $
                        {formatearNumero(fecha.totalVentasUsd ?? 0, 2)}
                      </Text>
                    ) : null}
                  </View>
                  <View style={styles.dayActions}>
                    <Pressable
                      onPress={() => seleccionar(fecha.dia, 'desde')}
                      accessibilityRole="button"
                      style={[styles.dateButton, desde === fecha.dia && styles.dateButtonActive]}
                    >
                      <Text
                        style={[
                          styles.dateButtonText,
                          desde === fecha.dia && styles.dateButtonTextActive,
                        ]}
                      >
                        Desde
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => seleccionar(fecha.dia, 'hasta')}
                      accessibilityRole="button"
                      style={[styles.dateButton, hasta === fecha.dia && styles.dateButtonActive]}
                    >
                      <Text
                        style={[
                          styles.dateButtonText,
                          hasta === fecha.dia && styles.dateButtonTextActive,
                        ]}
                      >
                        Hasta
                      </Text>
                    </Pressable>
                  </View>
                </View>
              ))
            )}
            <ListaPaginadaFooter
              mostrados={lista.mostrados}
              total={lista.total}
              onVerMas={lista.mostrarMas}
              etiqueta="fechas"
            />
          </ScrollView>

          <View style={styles.actions}>
            <Button label="Cancelar" variant="outline" onPress={onClose} style={{ flex: 1 }} />
            <Button
              label="Aplicar rango"
              onPress={aplicar}
              disabled={!desde || !hasta}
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
  selectionInfo: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
    backgroundColor: COLORS.bg,
    borderRadius: 10,
    padding: 10,
    marginBottom: 8,
  },
  selectionText: { fontSize: 11, color: COLORS.textSecondary, fontWeight: '600' },
  body: { flexShrink: 1 },
  bodyContent: { paddingBottom: 6 },
  empty: { fontSize: 13, color: COLORS.textMuted, fontStyle: 'italic', paddingVertical: 12 },
  dayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    paddingVertical: 9,
  },
  dayTitle: { fontSize: 14, fontWeight: '800', color: COLORS.text },
  dayMeta: { fontSize: 11, color: COLORS.textSecondary, marginTop: 2 },
  dayTotals: { fontSize: 10, color: COLORS.textMuted, marginTop: 2 },
  dayActions: { flexDirection: 'row', gap: 6 },
  dateButton: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 5,
    backgroundColor: COLORS.bg,
  },
  dateButtonActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  dateButtonText: { fontSize: 10, fontWeight: '700', color: COLORS.textSecondary },
  dateButtonTextActive: { color: '#FFFFFF' },
  actions: { flexDirection: 'row', gap: 10, marginTop: 10 },
});
