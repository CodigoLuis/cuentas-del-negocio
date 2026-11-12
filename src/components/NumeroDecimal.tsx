import { Text, type StyleProp, type TextStyle } from 'react-native';
import { formatearNumero } from '../lib/format';
import { COLORS } from './ui';

interface NumeroDecimalProps {
  valor: number;
  decimales?: number;
  prefijo?: string;
  sufijo?: string;
  style?: StyleProp<TextStyle>;
  decimalStyle?: StyleProp<TextStyle>;
}

/**
 * Muestra un número con la parte decimal en un tono más opaco.
 * Sirve para que los 4 decimales no se confundan con parte del monto.
 */
export function NumeroDecimal({
  valor,
  decimales = 4,
  prefijo = '',
  sufijo = '',
  style,
  decimalStyle,
}: NumeroDecimalProps) {
  const texto = formatearNumero(valor, decimales);
  const separador = texto.lastIndexOf(',');
  const entero = separador >= 0 ? texto.slice(0, separador) : texto;
  const parteDecimal = separador >= 0 ? texto.slice(separador + 1) : '';

  return (
    <Text style={style}>
      {prefijo}
      {entero}
      {parteDecimal ? <Text style={decimalStyle ?? styles.decimal}>,{parteDecimal}</Text> : null}
      {sufijo}
    </Text>
  );
}

const styles = {
  decimal: { color: COLORS.textMuted } as TextStyle,
};
