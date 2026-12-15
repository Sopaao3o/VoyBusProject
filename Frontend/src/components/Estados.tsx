import { useMemo } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { usePreferencias } from '../session/PreferenciasContext';
import type { Colores } from '../theme/colors';

function useEstilos() {
  const { colores } = usePreferencias();
  return useMemo(() => crearEstilos(colores), [colores]);
}

export function Cargando() {
  const { colores } = usePreferencias();
  const styles = useEstilos();
  return (
    <View style={styles.centro}>
      <ActivityIndicator size="large" color={colores.primary} />
    </View>
  );
}

export function ErrorMensaje({
  mensaje,
  onReintentar,
}: {
  mensaje: string;
  onReintentar?: () => void;
}) {
  const styles = useEstilos();
  return (
    <View style={styles.centro}>
      <Text style={styles.error}>{mensaje}</Text>
      {onReintentar && (
        <Pressable style={styles.boton} onPress={onReintentar} accessibilityRole="button">
          <Text style={styles.botonTexto}>Reintentar</Text>
        </Pressable>
      )}
    </View>
  );
}

export function Vacio({ mensaje }: { mensaje: string }) {
  const styles = useEstilos();
  return (
    <View style={styles.centro}>
      <Text style={styles.vacio}>{mensaje}</Text>
    </View>
  );
}

/** Error de un formulario, mostrado sobre el botón de enviar. */
export function CajaError({ mensaje }: { mensaje: string | null }) {
  const styles = useEstilos();
  if (!mensaje) return null;
  return (
    <Text style={styles.cajaError} accessibilityRole="alert">
      {mensaje}
    </Text>
  );
}

function crearEstilos(colores: Colores) {
  return StyleSheet.create({
    cajaError: {
      backgroundColor: colores.surface,
      borderColor: colores.accent,
      borderWidth: 1,
      borderRadius: 10,
      padding: 12,
      color: colores.accent,
      fontWeight: '600',
    },
    centro: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
    error: { color: colores.accent, fontSize: 16, textAlign: 'center' },
    vacio: { color: colores.textMuted, fontSize: 16, textAlign: 'center' },
    boton: {
      backgroundColor: colores.primary,
      paddingHorizontal: 20,
      paddingVertical: 10,
      borderRadius: 8,
    },
    botonTexto: { color: colores.onPrimary, fontWeight: '600' },
  });
}
