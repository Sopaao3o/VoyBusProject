import type { Ref } from 'react';
import { StyleSheet } from 'react-native';
import MapView, { type MapStyleElement, type MapViewProps, type Region } from 'react-native-maps';

import { usePreferencias } from '../../session/PreferenciasContext';

/** Vista inicial: el centro de Antofagasta, de la Universidad de Antofagasta a la UCN. */
export const ANTOFAGASTA: Region = {
  latitude: -23.638,
  longitude: -70.4,
  latitudeDelta: 0.13,
  longitudeDelta: 0.09,
};

// Oculta comercios y paradas de transporte del mapa base: en pantalla solo quedan
// los paraderos y las micros de VoyBus. (Solo aplica a Google Maps, es decir, Android.)
const ESTILO: MapStyleElement[] = [
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
];

// Con el tema oscuro (ACC-06), el mapa base también se oscurece.
const ESTILO_OSCURO: MapStyleElement[] = [
  ...ESTILO,
  { elementType: 'geometry', stylers: [{ color: '#1d2733' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#9fb0c3' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#111821' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#2c3a4b' }] },
  { featureType: 'road.arterial', elementType: 'geometry', stylers: [{ color: '#34465b' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#3f556e' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#0d1b2a' }] },
  { featureType: 'landscape.natural', elementType: 'geometry', stylers: [{ color: '#202c39' }] },
];

/** Mapa a pantalla completa, base de todas las vistas con mapa. */
export function Mapa({ ref, ...props }: MapViewProps & { ref?: Ref<MapView> }) {
  const { temaEfectivo } = usePreferencias();
  return (
    <MapView
      ref={ref}
      style={StyleSheet.absoluteFill}
      initialRegion={ANTOFAGASTA}
      customMapStyle={temaEfectivo === 'oscuro' ? ESTILO_OSCURO : ESTILO}
      showsPointsOfInterests={false}
      showsCompass={false}
      showsMyLocationButton={false}
      toolbarEnabled={false}
      rotateEnabled={false}
      pitchEnabled={false}
      {...props}
    />
  );
}
