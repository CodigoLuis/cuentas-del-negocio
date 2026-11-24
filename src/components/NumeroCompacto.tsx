import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, type StyleProp, type TextStyle } from 'react-native';
import { formatearCompacto, formatearNumero } from '../lib/format';
import { Button, COLORS } from './ui';
import { NumeroDecimal } from './NumeroDecimal';

interface NumeroCompactoProps {
  valor: number;
  decimales?: number;
  prefijo?: string;
  sufijo?: string;
  style?: StyleProp<TextStyle>;
  decimalStyle?: StyleProp<TextStyle>;
}

/**
 * Muestra montos grandes como `1,25 M` y permite tocar para ver el valor exacto.
 * Los montos menores a un millón se muestran completos.
 */
export function NumeroCompacto({
  valor,
  decimales = 2,
  prefijo = '',
  sufijo = '',
  style,
  decimalStyle,
}: NumeroCompactoProps) {
  const [visible, setVisible] = useState(false);
  const { texto, compacto } = formatearCompacto(valor, decimales);

  if (!compacto) {
    return (
      <NumeroDecimal
        valor={valor}
        decimales={decimales}
        prefijo={prefijo}
        sufijo={sufijo}
        style={style}
        decimalStyle={decimalStyle}
      />
    );
  }

  const completo = formatearNumero(valor, decimales);

  return (
    <>
      <Text
        style={style}
        onPress={() => setVisible(true)}
        accessibilityRole="button"
        accessibilityLabel={`${prefijo}${completo}${sufijo}. Toca para ver el valor completo.`}
      >
        {prefijo}
        {texto}
        {sufijo}
      </Text>
      <Modal
        visible={visible}
        transparent
        animationType="fade"
        onRequestClose={() => setVisible(false)}
        statusBarTranslucent
      >
        <Pressable style={styles.overlay} onPress={() => setVisible(false)}>
          <Pressable style={styles.card} onPress={() => {}}>
            <Text style={styles.label}>VALOR COMPLETO</Text>
            <Text style={styles.value}>
              {prefijo}
              {completo}
              {sufijo}
            </Text>
            <Text style={styles.note}>M = millones</Text>
            <Button
              label="Cerrar"
              variant="outline"
              compact
              onPress={() => setVisible(false)}
              style={{ marginTop: 12 }}
            />
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: COLORS.card,
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
  },
  label: { fontSize: 9, fontWeight: '800', color: COLORS.textMuted, letterSpacing: 1 },
  value: {
    fontSize: 26,
    fontWeight: '800',
    color: COLORS.primary,
    marginTop: 8,
    textAlign: 'center',
  },
  note: { fontSize: 11, color: COLORS.textSecondary, marginTop: 6 },
});
