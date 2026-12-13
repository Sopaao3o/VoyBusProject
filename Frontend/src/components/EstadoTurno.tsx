import { StyleSheet, Text, View } from 'react-native';

import type { EstadoTurno } from '../api/tipos';
import type { Colores } from '../theme/colors';
import { useColores, useEstilos } from '../theme/useTema';

const TEXTO: Record<EstadoTurno, string> = {
  programado: 'Programado',
  en_curso: 'En curso',
  finalizado: 'Finalizado',
};
const colorPorEstado = (colors: Colores): Record<EstadoTurno, string> => ({
  programado: colors.secondary,
  en_curso: colors.primary,
  finalizado: colors.textMuted,
});

export function InsigniaEstadoTurno({ estado }: { estado: EstadoTurno }) {
  const styles = useEstilos(crearEstilos);
  const COLOR = colorPorEstado(useColores());
  return (
    <View style={[styles.insignia, { backgroundColor: COLOR[estado] }]}>
      <Text style={styles.texto}>{TEXTO[estado]}</Text>
    </View>
  );
}

// Sin colores del tema: la insignia lleva el color del estado y texto blanco.
const crearEstilos = (_colors: Colores) =>
  StyleSheet.create({
    insignia: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
    texto: { color: '#fff', fontSize: 12, fontWeight: '700' },
  });
