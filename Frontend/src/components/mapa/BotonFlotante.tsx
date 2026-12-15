import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { Colores } from '../../theme/colors';
import { useColores, useEstilos } from '../../theme/useTema';

type Icono = ComponentProps<typeof Ionicons>['name'];

/** Botón redondo que flota sobre el mapa (volver, cuenta, mi ubicación). */
export function BotonFlotante({
  icono,
  texto,
  etiqueta,
  insignia,
  onPress,
}: {
  icono?: Icono;
  /** Texto corto en lugar del ícono, por ejemplo la inicial del nombre. */
  texto?: string;
  etiqueta: string;
  /** Número de avisos pendientes que se muestra como insignia roja. */
  insignia?: number;
  onPress: () => void;
}) {
  const colors = useColores();
  const styles = useEstilos(crearEstilos);
  return (
    <Pressable
      style={({ pressed }) => [styles.boton, pressed && styles.presionado]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      hitSlop={6}
    >
      {texto ? (
        <Text style={styles.texto}>{texto}</Text>
      ) : (
        <Ionicons name={icono ?? 'ellipse'} size={22} color={colors.text} />
      )}
      {insignia !== undefined && insignia > 0 && (
        <View style={styles.insignia} pointerEvents="none">
          <Text style={styles.insigniaTexto}>{insignia > 9 ? '9+' : insignia}</Text>
        </View>
      )}
    </Pressable>
  );
}

const crearEstilos = (colors: Colores) =>
  StyleSheet.create({
    boton: {
      width: 48,
      height: 48,
      borderRadius: 24,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: '#0F2A4A',
      shadowOpacity: 0.2,
      shadowRadius: 8,
      shadowOffset: { width: 0, height: 2 },
      elevation: 6,
    },
    presionado: { opacity: 0.75 },
    texto: { fontSize: 18, fontWeight: '700', color: colors.primary },
    insignia: {
      position: 'absolute',
      top: -2,
      right: -2,
      minWidth: 20,
      height: 20,
      borderRadius: 10,
      paddingHorizontal: 5,
      backgroundColor: colors.accent,
      borderWidth: 2,
      borderColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    insigniaTexto: { color: colors.onPeligro, fontSize: 10, fontWeight: '800' },
  });
