// Paleta de VoyBus (variante azul, inspirada en las micros de Antofagasta).
// ACC-06: dos paletas para el tema claro y oscuro. `colors` sigue siendo la paleta clara para
// las pantallas que todavía usan colores fijos; las pantallas nuevas usan `usePreferencias()` y
// su `colores` para cambiar al instante cuando se elige otro tema.

export interface Colores {
  primary: string;
  secondary: string;
  accent: string;
  background: string;
  surface: string;
  /** Fondo de bloques suaves (por ejemplo, el círculo de un icono). */
  surfaceAlt: string;
  text: string;
  textMuted: string;
  border: string;
  /** Texto e iconos sobre `primary` (encabezados y botones). */
  onPrimary: string;
  onSecondary: string;
  /** Fondo y texto de la barra superior de navegación. */
  header: string;
  headerText: string;
  /** Botón de una acción destructiva. */
  peligro: string;
  onPeligro: string;
  warning: string;
  warningBg: string;
  exito: string;
  exitoBg: string;
}

export type TemaEfectivo = 'claro' | 'oscuro';

const claro: Colores = {
  primary: '#1E5FC9',
  secondary: '#3D9BE0',
  accent: '#D92B3A',
  background: '#F4F7FB',
  surface: '#FFFFFF',
  surfaceAlt: '#E8F0FC',
  text: '#1A1D23',
  textMuted: '#5B6573',
  border: '#D5DEEA',
  onPrimary: '#FFFFFF',
  onSecondary: '#0F2A4A',
  header: '#1E5FC9',
  headerText: '#FFFFFF',
  peligro: '#D92B3A',
  onPeligro: '#FFFFFF',
  warning: '#B26A00',
  warningBg: '#FFF4DB',
  exito: '#1E7B4B',
  exitoBg: '#E4F5EC',
};

const oscuro: Colores = {
  primary: '#2E6BD1',
  secondary: '#3D9BE0',
  accent: '#FF6B78',
  background: '#0E1621',
  surface: '#17222F',
  surfaceAlt: '#1F2E3F',
  text: '#F2F6FB',
  textMuted: '#A6B4C4',
  border: '#2B3A4C',
  onPrimary: '#FFFFFF',
  onSecondary: '#E8F1FB',
  header: '#101A25',
  headerText: '#F2F6FB',
  peligro: '#A62435',
  onPeligro: '#FFFFFF',
  warning: '#F0B45A',
  warningBg: '#3A2E17',
  exito: '#5BD49A',
  exitoBg: '#13301F',
};

export const paletas: Record<TemaEfectivo, Colores> = { claro, oscuro };

/** Paleta clara compartida por las pantallas que aún no siguen el tema elegido. */
export const colors = claro;
