import { StyleSheet, Text, View } from 'react-native';
import { Button, COLORS } from './ui';

interface ListaPaginadaFooterProps {
  mostrados: number;
  total: number;
  onVerMas: () => void;
  etiqueta?: string;
}

/** Pie de lista con el conteo visible y el botón para cargar el siguiente bloque. */
export function ListaPaginadaFooter({
  mostrados,
  total,
  onVerMas,
  etiqueta = 'registros',
}: ListaPaginadaFooterProps) {
  if (total === 0) return null;

  return (
    <View style={styles.container}>
      <Text style={styles.text}>
        Mostrando {mostrados} de {total} {etiqueta}
      </Text>
      {mostrados < total ? (
        <Button
          label="Ver más"
          variant="outline"
          compact
          onPress={onVerMas}
          style={styles.button}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { paddingVertical: 12, alignItems: 'center', gap: 8 },
  text: { fontSize: 11, color: COLORS.textSecondary, fontWeight: '600' },
  button: { minWidth: 140 },
});
