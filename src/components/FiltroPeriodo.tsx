import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Input, Select, COLORS } from './ui';
import {
  rangoAnioActual,
  rangoDia,
  rangoMesActual,
  rangoPersonalizado,
  rangoSemanaActual,
  rangoTrimestreActual,
  type RangoExportacion,
} from '../lib/rangoFechas';
import { hoyFechaInput } from '../lib/format';

export type PresetPeriodo =
  'dia' | 'semana' | 'mes' | 'trimestre' | 'anio' | 'todo' | 'personalizado';

const OPCIONES: { label: string; value: PresetPeriodo }[] = [
  { label: 'Un día', value: 'dia' },
  { label: 'Esta semana', value: 'semana' },
  { label: 'Este mes', value: 'mes' },
  { label: 'Este trimestre', value: 'trimestre' },
  { label: 'Este año', value: 'anio' },
  { label: 'Todo el historial', value: 'todo' },
  { label: 'Personalizado', value: 'personalizado' },
];

function fechaValida(fecha: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return false;
  return !Number.isNaN(new Date(`${fecha}T12:00:00`).getTime());
}

function primerDiaMes(): string {
  const hoy = new Date();
  return `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-01`;
}

/** Maneja el período seleccionado y devuelve el rango de fechas equivalente. */
export function useFiltroPeriodo(inicial: PresetPeriodo = 'mes') {
  const [preset, setPreset] = useState<PresetPeriodo>(inicial);
  const [diaCustom, setDiaCustom] = useState(hoyFechaInput());
  const [desdeCustom, setDesdeCustom] = useState(primerDiaMes());
  const [hastaCustom, setHastaCustom] = useState(hoyFechaInput());

  const rango: RangoExportacion | null = useMemo(() => {
    if (preset === 'dia') return fechaValida(diaCustom) ? rangoDia(diaCustom) : null;
    if (preset === 'semana') return rangoSemanaActual();
    if (preset === 'trimestre') return rangoTrimestreActual();
    if (preset === 'anio') return rangoAnioActual();
    if (preset === 'todo') return { desde: null, hasta: null, etiqueta: 'Todo el historial' };
    if (preset === 'mes') return rangoMesActual();

    if (!fechaValida(desdeCustom) || !fechaValida(hastaCustom)) return null;
    if (desdeCustom > hastaCustom) return null;
    return rangoPersonalizado(desdeCustom, hastaCustom);
  }, [desdeCustom, diaCustom, hastaCustom, preset]);

  return {
    preset,
    setPreset,
    diaCustom,
    setDiaCustom,
    desdeCustom,
    setDesdeCustom,
    hastaCustom,
    setHastaCustom,
    rango,
  };
}

/** Selector compacto de período para encabezados de listas. */
export function SelectorPeriodo({
  preset,
  onPreset,
  dia,
  onDia,
  desde,
  onDesde,
  hasta,
  onHasta,
  rango,
  resumen,
}: {
  preset: PresetPeriodo;
  onPreset: (preset: PresetPeriodo) => void;
  dia: string;
  onDia: (fecha: string) => void;
  desde: string;
  onDesde: (fecha: string) => void;
  hasta: string;
  onHasta: (fecha: string) => void;
  rango: RangoExportacion | null;
  resumen?: string;
}) {
  return (
    <View>
      <Select
        label="Período"
        value={preset}
        options={OPCIONES}
        onChange={onPreset}
        containerStyle={styles.select}
      />

      {preset === 'dia' ? (
        <Input
          label="Día"
          value={dia}
          onChangeText={onDia}
          placeholder="AAAA-MM-DD"
          keyboardType="numbers-and-punctuation"
          containerStyle={{ marginTop: 10, marginBottom: 0 }}
        />
      ) : null}

      {preset === 'personalizado' ? (
        <View style={styles.customRow}>
          <Input
            label="Desde"
            value={desde}
            onChangeText={onDesde}
            placeholder="AAAA-MM-DD"
            keyboardType="numbers-and-punctuation"
            containerStyle={{ flex: 1, marginBottom: 0 }}
          />
          <Input
            label="Hasta"
            value={hasta}
            onChangeText={onHasta}
            placeholder="AAAA-MM-DD"
            keyboardType="numbers-and-punctuation"
            containerStyle={{ flex: 1, marginBottom: 0 }}
          />
        </View>
      ) : null}

      {!rango ? (
        <Text style={styles.error}>
          Escribe fechas válidas en formato AAAA-MM-DD. La fecha inicial no puede ser posterior a la
          final.
        </Text>
      ) : (
        <Text style={styles.rango}>
          {rango.etiqueta}
          {resumen ? ` · ${resumen}` : ''}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  select: { marginBottom: 0, marginTop: 10 },
  customRow: { flexDirection: 'row', gap: 10, marginTop: 10 },
  rango: { fontSize: 11, color: COLORS.textSecondary, marginTop: 6, fontWeight: '600' },
  error: { fontSize: 11, color: COLORS.danger, marginTop: 6, lineHeight: 16 },
});
