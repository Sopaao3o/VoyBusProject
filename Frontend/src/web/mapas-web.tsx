// Reemplazo de react-native-maps para la versión web (ver metro.config.js). El mapa solo
// funciona en el celular o el emulador; en la web se muestra un aviso y lo demás de la
// pantalla (paneles, listas, botones) sigue funcionando para probar.
import { useImperativeHandle, type ReactNode, type Ref } from 'react';
import { StyleSheet, Text, View, type ViewStyle } from 'react-native';

interface MapaWeb {
  fitToCoordinates: () => void;
  animateToRegion: () => void;
  animateCamera: () => void;
}

export default function MapView({
  ref,
  style,
  onMapReady,
}: {
  ref?: Ref<MapaWeb>;
  style?: ViewStyle;
  onMapReady?: () => void;
  children?: ReactNode;
  [prop: string]: unknown;
}) {
  useImperativeHandle(ref, () => {
    onMapReady?.();
    return { fitToCoordinates() {}, animateToRegion() {}, animateCamera() {} };
  });
  return (
    <View style={[styles.fondo, style]}>
      <Text style={styles.texto}>El mapa se ve en la app del celular o en el emulador.</Text>
    </View>
  );
}

export const Marker = () => null;
export const Polyline = () => null;
export const Polygon = () => null;
export const Circle = () => null;
export const PROVIDER_GOOGLE = 'google';

const styles = StyleSheet.create({
  fondo: { backgroundColor: '#DDE6F0', alignItems: 'center', justifyContent: 'center' },
  texto: { color: '#5B6573', fontSize: 14, padding: 24, textAlign: 'center' },
});
