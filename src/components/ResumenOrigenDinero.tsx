import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { NumeroDecimal } from './NumeroDecimal';
import { NumeroCompacto } from './NumeroCompacto';
import { Card, COLORS, SectionTitle } from './ui';
import type { OrigenDineroFila } from '../db/repositories/cajaRepo';

interface ResumenOrigenDineroProps {
  filas: OrigenDineroFila[];
}

/**
 * Resumen de entradas y salidas agrupadas por origen.
 * Vive dentro de Caja y Bolsillos para no duplicar una pantalla completa.
 */
export function ResumenOrigenDinero({ filas }: ResumenOrigenDineroProps) {
  const totales = useMemo(
    () => ({
      entradas: filas.reduce((acc, fila) => acc + fila.entradasUsd, 0),
      salidas: filas.reduce((acc, fila) => acc + fila.salidasUsd, 0),
    }),
    [filas]
  );

  const balance = totales.entradas - totales.salidas;

  return (
    <>
      <Card style={styles.hero}>
        <Text style={styles.heroLabel}>BALANCE DEL PERÍODO</Text>
        <Text style={styles.heroSub}>Entradas menos salidas</Text>
        <NumeroCompacto
          valor={balance}
          decimales={2}
          prefijo="$"
          style={[styles.heroValue, { color: balance >= 0 ? '#FFFFFF' : '#FFD2CC' }]}
          decimalStyle={{ color: 'rgba(255,255,255,0.55)' }}
        />
        <View style={styles.heroRow}>
          <Text style={styles.heroSmall}>Entradas: ${totales.entradas.toFixed(2)}</Text>
          <Text style={styles.heroSmall}>Salidas: ${totales.salidas.toFixed(2)}</Text>
        </View>
      </Card>

      <SectionTitle title="Detalle por origen" />
      {filas.length === 0 ? (
        <Text style={styles.empty}>No hay movimientos en este período.</Text>
      ) : (
        filas.map((fila) => {
          const neto = fila.entradasUsd - fila.salidasUsd;
          return (
            <Card key={fila.origen} style={styles.rowCard}>
              <View style={styles.rowTop}>
                <Text style={styles.rowTitle}>{fila.origen}</Text>
                <NumeroDecimal
                  valor={neto}
                  decimales={2}
                  prefijo="$"
                  style={[styles.rowNeto, { color: neto >= 0 ? COLORS.secondary : COLORS.danger }]}
                />
              </View>
              <View style={styles.rowDetail}>
                <Text style={styles.rowDetailText}>
                  Entradas: ${fila.entradasUsd.toFixed(2)}
                  {fila.entradasBs > 0.0001 ? ` · Bs. ${fila.entradasBs.toFixed(2)}` : ''}
                </Text>
                <Text style={styles.rowDetailText}>
                  Salidas: ${fila.salidasUsd.toFixed(2)}
                  {fila.salidasBs > 0.0001 ? ` · Bs. ${fila.salidasBs.toFixed(2)}` : ''}
                </Text>
              </View>
            </Card>
          );
        })
      )}

      <View style={styles.note}>
        <Text style={styles.noteText}>
          Las conversiones no son ingreso ni gasto: solo cambian el dinero de bolsillo. Los cobros
          de ventas incluyen ventas de contado y abonos de facturas fiadas.
        </Text>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  hero: {
    backgroundColor: COLORS.primaryDark,
    padding: 18,
    borderRadius: 14,
    marginBottom: 12,
  },
  heroLabel: { fontSize: 9, fontWeight: '800', letterSpacing: 1, color: '#8FB8D4' },
  heroSub: { fontSize: 11, color: '#B9D7EA', marginTop: 3 },
  heroValue: { fontSize: 34, fontWeight: '800', marginVertical: 4 },
  heroRow: { flexDirection: 'row', gap: 16, marginTop: 4 },
  heroSmall: { fontSize: 10, color: '#B9D7EA' },
  rowCard: { padding: 14, marginBottom: 8 },
  rowTop: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  rowTitle: { flex: 1, fontSize: 14, fontWeight: '800', color: COLORS.text },
  rowNeto: { fontSize: 14, fontWeight: '800' },
  rowDetail: { marginTop: 6, gap: 2 },
  rowDetailText: { fontSize: 11, color: COLORS.textSecondary },
  empty: { fontSize: 13, color: COLORS.textMuted, fontStyle: 'italic', padding: 10 },
  note: {
    backgroundColor: COLORS.infoBg,
    borderRadius: 10,
    padding: 12,
    marginTop: 8,
  },
  noteText: { fontSize: 11, color: COLORS.textSecondary, lineHeight: 17 },
});
