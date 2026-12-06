import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { usePreferencias } from '../../session/PreferenciasContext';

/** ACC-06: bloque de preferencias con un título y una frase corta que explica el grupo. */
export function Seccion({
  titulo,
  descripcion,
  children,
}: {
  titulo: string;
  descripcion?: string;
  children: ReactNode;
}) {
  const { colores } = usePreferencias();
  return (
    <View style={styles.seccion}>
      <Text style={[styles.seccionTitulo, { color: colores.text }]}>{titulo}</Text>
      {descripcion && (
        <Text style={[styles.seccionDescripcion, { color: colores.textMuted }]}>{descripcion}</Text>
      )}
      <View
        style={[styles.tarjeta, { backgroundColor: colores.surface, borderColor: colores.border }]}
      >
        {children}
      </View>
    </View>
  );
}

/** Una opción de selección única (idioma o tema) con su explicación corta. */
export function OpcionSeleccionable({
  titulo,
  descripcion,
  seleccionada,
  onPress,
  deshabilitada,
}: {
  titulo: string;
  descripcion?: string;
  seleccionada: boolean;
  onPress: () => void;
  deshabilitada?: boolean;
}) {
  const { colores } = usePreferencias();
  const texto = seleccionada ? colores.onPrimary : colores.text;
  const detalle = seleccionada ? colores.onPrimary : colores.textMuted;

  return (
    <Pressable
      onPress={onPress}
      disabled={deshabilitada}
      accessibilityRole="radio"
      accessibilityState={{ selected: seleccionada, disabled: deshabilitada }}
      style={({ pressed }) => [
        styles.opcion,
        {
          backgroundColor: seleccionada ? colores.primary : colores.surface,
          borderColor: seleccionada ? colores.primary : colores.border,
          opacity: deshabilitada ? 0.5 : pressed ? 0.85 : 1,
        },
      ]}
    >
      <View style={styles.opcionTextos}>
        <Text style={[styles.opcionTitulo, { color: texto }]}>{titulo}</Text>
        {descripcion && (
          <Text style={[styles.opcionDescripcion, { color: detalle }]}>{descripcion}</Text>
        )}
      </View>
      {seleccionada && <Ionicons name="checkmark-circle" size={22} color={colores.onPrimary} />}
    </Pressable>
  );
}

/** Una preferencia que se activa o desactiva, con su explicación corta. */
export function FilaInterruptor({
  titulo,
  descripcion,
  valor,
  onCambio,
  deshabilitada,
}: {
  titulo: string;
  descripcion: string;
  valor: boolean;
  onCambio: (valor: boolean) => void;
  deshabilitada?: boolean;
}) {
  const { colores } = usePreferencias();
  return (
    <View style={styles.fila}>
      <View style={styles.filaTextos}>
        <Text style={[styles.filaTitulo, { color: colores.text }]}>{titulo}</Text>
        <Text style={[styles.filaDescripcion, { color: colores.textMuted }]}>{descripcion}</Text>
      </View>
      <Switch
        value={valor}
        onValueChange={onCambio}
        disabled={deshabilitada}
        accessibilityLabel={titulo}
        accessibilityRole="switch"
        accessibilityState={{ checked: valor, disabled: deshabilitada }}
        trackColor={{ false: colores.border, true: colores.primary }}
        thumbColor={valor ? colores.onPrimary : '#F4F7FB'}
        ios_backgroundColor={colores.border}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  seccion: { gap: 8 },
  seccionTitulo: { fontSize: 16, fontWeight: '700' },
  seccionDescripcion: { fontSize: 14 },
  tarjeta: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 10,
  },
  opcion: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  opcionTextos: { flex: 1, gap: 2 },
  opcionTitulo: { fontSize: 15, fontWeight: '600' },
  opcionDescripcion: { fontSize: 13 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  filaTextos: { flex: 1, gap: 2 },
  filaTitulo: { fontSize: 15, fontWeight: '600' },
  filaDescripcion: { fontSize: 13 },
});
