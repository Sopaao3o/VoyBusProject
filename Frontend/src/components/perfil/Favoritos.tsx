import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { LineaFavorita, Paradero } from '../../api/tipos';
import { usePreferencias } from '../../session/PreferenciasContext';
import type { Colores } from '../../theme/colors';
import { InsigniaLinea } from '../Etiquetas';

function BotonQuitar({
  etiqueta,
  onPress,
  deshabilitado,
}: {
  etiqueta: string;
  onPress: () => void;
  deshabilitado: boolean;
}) {
  const { colores } = usePreferencias();
  const styles = useMemo(() => crearEstilos(colores), [colores]);
  return (
    <Pressable
      onPress={onPress}
      disabled={deshabilitado}
      accessibilityRole="button"
      accessibilityLabel={`Quitar ${etiqueta} de tus favoritos`}
      accessibilityState={{ disabled: deshabilitado }}
      hitSlop={8}
      style={({ pressed }) => [
        styles.quitar,
        pressed && styles.presionado,
        deshabilitado && styles.deshabilitado,
      ]}
    >
      <Ionicons name="trash-outline" size={20} color={colores.accent} />
    </Pressable>
  );
}

/** ACC-05: una línea guardada como favorita, con su botón para quitarla. */
export function FilaLineaFavorita({
  linea,
  onQuitar,
  quitando,
}: {
  linea: LineaFavorita;
  onQuitar: () => void;
  quitando: boolean;
}) {
  const { colores } = usePreferencias();
  const styles = useMemo(() => crearEstilos(colores), [colores]);
  return (
    <View style={styles.fila}>
      <InsigniaLinea linea={linea} />
      <View style={styles.textos}>
        <Text style={styles.titulo}>{linea.nombre}</Text>
        {linea.estado_servicio !== 'activa' && (
          <Text style={styles.detalle}>Servicio {linea.estado_servicio}</Text>
        )}
      </View>
      <BotonQuitar
        etiqueta={`la línea ${linea.codigo}`}
        onPress={onQuitar}
        deshabilitado={quitando}
      />
    </View>
  );
}

/** ACC-05: un paradero guardado como favorito, con su botón para quitarlo. */
export function FilaParaderoFavorito({
  paradero,
  onQuitar,
  quitando,
}: {
  paradero: Paradero;
  onQuitar: () => void;
  quitando: boolean;
}) {
  const { colores } = usePreferencias();
  const styles = useMemo(() => crearEstilos(colores), [colores]);
  return (
    <View style={styles.fila}>
      <View style={styles.icono}>
        <Ionicons name="location" size={18} color={colores.primary} />
      </View>
      <View style={styles.textos}>
        <Text style={styles.titulo}>{paradero.nombre}</Text>
        <Text style={styles.detalle}>Código {paradero.codigo}</Text>
      </View>
      <BotonQuitar
        etiqueta={`el paradero ${paradero.nombre}`}
        onPress={onQuitar}
        deshabilitado={quitando}
      />
    </View>
  );
}

function crearEstilos(colores: Colores) {
  return StyleSheet.create({
    fila: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      backgroundColor: colores.surface,
      borderColor: colores.border,
      borderWidth: 1,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 10,
    },
    textos: { flex: 1, gap: 2 },
    titulo: { fontSize: 15, fontWeight: '600', color: colores.text },
    detalle: { fontSize: 13, color: colores.textMuted },
    icono: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: colores.surfaceAlt,
      alignItems: 'center',
      justifyContent: 'center',
    },
    quitar: { padding: 6, borderRadius: 8 },
    presionado: { opacity: 0.6 },
    deshabilitado: { opacity: 0.4 },
  });
}
