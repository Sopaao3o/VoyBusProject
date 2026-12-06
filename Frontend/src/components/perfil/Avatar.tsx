import { Image, StyleSheet, Text, View } from 'react-native';

import { colors } from '../../theme/colors';

/** Iniciales para el avatar cuando no hay foto: "Ana Pasajera" → "AP". */
function iniciales(nombre: string) {
  const partes = nombre.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return '?';
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return `${partes[0][0]}${partes[1][0]}`.toUpperCase();
}

/** ACC-05: foto del perfil o, si no hay, las iniciales del nombre. */
export function Avatar({
  nombre,
  foto,
  tamano = 96,
}: {
  nombre: string;
  foto: string | null;
  tamano?: number;
}) {
  const estilo = { width: tamano, height: tamano, borderRadius: tamano / 2 };
  return (
    <View
      style={[styles.marco, estilo]}
      accessibilityRole="image"
      accessibilityLabel={
        foto ? `Foto de perfil de ${nombre}` : `Avatar con las iniciales de ${nombre}`
      }
    >
      {foto ? (
        <Image source={{ uri: foto }} style={estilo} resizeMode="cover" />
      ) : (
        <Text style={[styles.iniciales, { fontSize: tamano * 0.34 }]}>{iniciales(nombre)}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  marco: {
    backgroundColor: colors.background,
    borderColor: colors.border,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  iniciales: { color: colors.primary, fontWeight: '700' },
});
