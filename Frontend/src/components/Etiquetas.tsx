import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { Linea } from '../api/tipos';
import { usePreferencias } from '../session/PreferenciasContext';
import type { Colores } from '../theme/colors';
import { esColorClaro, textoDeLinea } from '../utils/colorLinea';

/** Código de la línea con su color (ej. "103"). */
export function InsigniaLinea({
  linea,
}: {
  linea: Pick<Linea, 'codigo' | 'color' | 'color_texto'>;
}) {
  // Con los colores del letrero real de la línea. Una línea blanca (la 112) lleva borde.
  const texto = textoDeLinea(linea);
  return (
    <View
      style={[
        styles.insignia,
        { backgroundColor: linea.color },
        esColorClaro(linea.color) && { borderWidth: 1.5, borderColor: texto },
      ]}
    >
      <Text style={[styles.insigniaTexto, { color: texto }]}>{linea.codigo}</Text>
    </View>
  );
}

export function Aviso({ texto }: { texto: string }) {
  const { colores } = usePreferencias();
  const styles = useMemo(() => crearEstilos(colores), [colores]);
  return (
    <View style={styles.aviso}>
      <Text style={styles.avisoTexto}>{texto}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  insignia: {
    minWidth: 52,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 8,
    alignItems: 'center',
  },
  insigniaTexto: { color: '#fff', fontWeight: '700', fontSize: 16 },
});

function crearEstilos(colores: Colores) {
  return StyleSheet.create({
    aviso: { backgroundColor: colores.warningBg, borderRadius: 8, padding: 10 },
    avisoTexto: { color: colores.warning, fontSize: 14 },
  });
}
