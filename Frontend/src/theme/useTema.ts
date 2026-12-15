// ACC-06: colores y estilos del tema elegido (claro, oscuro o el del teléfono).
// Cada pantalla arma sus estilos con `crearEstilos(colors)` y los obtiene con
// `useEstilos(crearEstilos)`: cambian al instante cuando se elige otro tema.
import { useMemo } from 'react';

import { usePreferencias } from '../session/PreferenciasContext';
import type { Colores } from './colors';

/** La paleta del tema que se está usando. */
export function useColores(): Colores {
  return usePreferencias().colores;
}

/** Los estilos de una pantalla con la paleta del tema (se recalculan solo al cambiar de tema). */
export function useEstilos<T>(crear: (colors: Colores) => T): T {
  const colores = useColores();
  return useMemo(() => crear(colores), [crear, colores]);
}
