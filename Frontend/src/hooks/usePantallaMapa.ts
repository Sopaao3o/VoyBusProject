import { useFocusEffect } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import { useCallback } from 'react';

import { usePreferencias } from '../session/PreferenciasContext';

/**
 * En las pantallas con mapa no hay barra azul arriba: la hora y la batería se muestran
 * en oscuro mientras la pantalla está visible (en blanco con el tema oscuro, porque el mapa
 * también se oscurece), y vuelven a blanco al salir.
 */
export function usePantallaMapa() {
  const { temaEfectivo } = usePreferencias();
  useFocusEffect(
    useCallback(() => {
      setStatusBarStyle(temaEfectivo === 'oscuro' ? 'light' : 'dark');
      return () => setStatusBarStyle('light');
    }, [temaEfectivo]),
  );
}
