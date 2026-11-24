import { useState } from 'react';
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
import { Button, COLORS, Input } from './ui';
import { formatearFecha, hoyFechaInput, isoAFechaInput, parsearFechaInput } from '../lib/format';
import {
  descripcionRango,
  rangoAnioActual,
  rangoMesActual,
  rangoPersonalizado,
  rangoSemanaActual,
  rangoTodo,
  type RangoExportacion,
} from '../lib/rangoFechas';

type OpcionRango = 'todo' | 'anio' | 'mes' | 'semana' | 'personalizado';

interface ModalRangoExcelProps {
  visible: boolean;
  tipo: 'facturas' | 'compras' | 'reporte';
  onClose: () => void;
  onConfirm: (rango: RangoExportacion) => void;
}

function inicioMesActual(): string {
  const hoy = new Date();
  return `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-01`;
}

function formatearDia(dia: string): string {
  return formatearFecha(parsearFechaInput(dia));
}

function formatearRango(rango: RangoExportacion): string {
  if (!rango.desde || !rango.hasta) return descripcionRango(rango);
  return `${formatearDia(rango.desde)} — ${formatearDia(rango.hasta)}`;
}

/**
 * Modal para elegir el rango de fechas de un reporte Excel.
 * Ofrece todo el historial, el año, el mes, la semana o un rango manual.
 */
export function ModalRangoExcel({ visible, tipo, onClose, onConfirm }: ModalRangoExcelProps) {
  const [opcion, setOpcion] = useState<OpcionRango>('todo');
  const [desde, setDesde] = useState(inicioMesActual());
  const [hasta, setHasta] = useState(hoyFechaInput());
  const [error, setError] = useState<string | null>(null);

  const reiniciar = () => {
    setOpcion(tipo === 'reporte' ? 'mes' : 'todo');
    setDesde(inicioMesActual());
    setHasta(hoyFechaInput());
    setError(null);
  };

  const opciones: { key: OpcionRango; label: string; detalle: string }[] = [
    {
      key: 'todo',
      label: 'Todo el historial',
      detalle:
        tipo === 'reporte'
          ? 'Todas las transacciones del negocio'
          : `Todas las ${tipo} registradas`,
    },
    { key: 'anio', label: 'Este año', detalle: formatearRango(rangoAnioActual()) },
    { key: 'mes', label: 'Este mes', detalle: formatearRango(rangoMesActual()) },
    { key: 'semana', label: 'Esta semana', detalle: formatearRango(rangoSemanaActual()) },
    {
      key: 'personalizado',
      label: 'Personalizado',
      detalle: 'Elige las fechas de inicio y fin',
    },
  ];

  const obtenerRango = (): RangoExportacion | null => {
    if (opcion === 'todo') return rangoTodo();
    if (opcion === 'anio') return rangoAnioActual();
    if (opcion === 'mes') return rangoMesActual();
    if (opcion === 'semana') return rangoSemanaActual();

    const desdeIso = parsearFechaInput(desde);
    const hastaIso = parsearFechaInput(hasta);
    if (!desdeIso || !hastaIso) {
      setError('Escribe fechas válidas en formato AAAA-MM-DD.');
      return null;
    }

    const desdeDia = isoAFechaInput(desdeIso);
    const hastaDia = isoAFechaInput(hastaIso);
    if (!desdeDia || !hastaDia) {
      setError('Escribe fechas válidas en formato AAAA-MM-DD.');
      return null;
    }
    if (desdeDia > hastaDia) {
      setError('La fecha "Desde" no puede ser posterior a "Hasta".');
      return null;
    }

    setError(null);
    return rangoPersonalizado(desdeDia, hastaDia);
  };

  const confirmar = () => {
    const rango = obtenerRango();
    if (!rango) return;
    onClose();
    onConfirm(rango);
  };

  const seleccionar = (valor: OpcionRango) => {
    setOpcion(valor);
    setError(null);
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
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
        <View style={styles.sheet} accessibilityViewIsModal>
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Compartir Excel</Text>
              <Text style={styles.subtitle}>
                {tipo === 'reporte'
                  ? 'Elige el rango de fechas del reporte completo.'
                  : `Elige el rango de ${tipo === 'facturas' ? 'facturas' : 'compras'} a incluir.`}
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
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {opciones.map((item) => {
              const activo = opcion === item.key;
              return (
                <Pressable
                  key={item.key}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: activo }}
                  onPress={() => seleccionar(item.key)}
                  style={[styles.option, activo && styles.optionActive]}
                >
                  <View style={[styles.radio, activo && styles.radioActive]}>
                    {activo ? <View style={styles.radioDot} /> : null}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.optionLabel, activo && styles.optionLabelActive]}>
                      {item.label}
                    </Text>
                    <Text style={styles.optionDetail}>{item.detalle}</Text>
                  </View>
                </Pressable>
              );
            })}

            {opcion === 'personalizado' ? (
              <View style={styles.custom}>
                <Input
                  label="Desde"
                  value={desde}
                  onChangeText={(valor) => {
                    setDesde(valor);
                    setError(null);
                  }}
                  placeholder="AAAA-MM-DD"
                  hint="Formato: año-mes-día"
                />
                <Input
                  label="Hasta"
                  value={hasta}
                  onChangeText={(valor) => {
                    setHasta(valor);
                    setError(null);
                  }}
                  placeholder="AAAA-MM-DD"
                  hint="Formato: año-mes-día"
                />
                {error ? <Text style={styles.error}>{error}</Text> : null}
              </View>
            ) : null}
          </ScrollView>

          <Button label="Compartir Excel" icon="📤" onPress={confirmar} />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    padding: 20,
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(15, 35, 50, 0.55)',
  },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 18,
    width: '100%',
    maxWidth: 480,
    maxHeight: '90%',
    alignSelf: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    marginBottom: 12,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.text,
  },
  subtitle: {
    marginTop: 3,
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  close: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  body: {
    maxHeight: 420,
    flexShrink: 1,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.card,
    marginBottom: 8,
  },
  optionActive: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.infoBg,
  },
  radio: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioActive: {
    borderColor: COLORS.primary,
  },
  radioDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.primary,
  },
  optionLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
  },
  optionLabelActive: {
    color: COLORS.primary,
  },
  optionDetail: {
    fontSize: 11,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  custom: {
    marginTop: 4,
    marginBottom: 8,
  },
  error: {
    color: COLORS.danger,
    fontSize: 12,
    marginBottom: 8,
  },
});
