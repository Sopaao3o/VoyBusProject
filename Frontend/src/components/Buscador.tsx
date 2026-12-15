import { StyleSheet, TextInput } from 'react-native';

import type { Colores } from '../theme/colors';
import { useColores, useEstilos } from '../theme/useTema';

export function Buscador({
  valor,
  onCambio,
  placeholder,
}: {
  valor: string;
  onCambio: (texto: string) => void;
  placeholder: string;
}) {
  const colors = useColores();
  const styles = useEstilos(crearEstilos);
  return (
    <TextInput
      style={styles.input}
      value={valor}
      onChangeText={onCambio}
      placeholder={placeholder}
      placeholderTextColor={colors.textMuted}
      autoCapitalize="none"
      autoCorrect={false}
      clearButtonMode="while-editing"
      accessibilityLabel={placeholder}
    />
  );
}

const crearEstilos = (colors: Colores) =>
  StyleSheet.create({
    input: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderWidth: 1,
      borderRadius: 10,
      paddingHorizontal: 14,
      paddingVertical: 10,
      fontSize: 16,
      color: colors.text,
      margin: 16,
      marginBottom: 8,
    },
  });
