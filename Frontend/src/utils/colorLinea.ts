// Colores de cada línea: el de su letrero (fondo) y el de su número (texto), como en las micros
// reales de Antofagasta (por ejemplo, la 110 en amarillo con números rojos).

export interface ConColorDeLinea {
  color: string;
  color_texto?: string | null;
}

/** Brillo percibido de un color #RRGGBB, de 0 (negro) a 255 (blanco). */
function brillo(hex: string) {
  const limpio = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(limpio.slice(i, i + 2), 16) || 0);
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

/** Un color tan claro que no se distingue sobre un fondo claro (blanco, amarillo). */
export function esColorClaro(hex: string) {
  return brillo(hex) > 200;
}

/** Color del número sobre el color de la línea: el real si se conoce, si no blanco o negro. */
export function textoDeLinea(linea: ConColorDeLinea) {
  return linea.color_texto ?? (brillo(linea.color) > 150 ? '#0F2A4A' : '#FFFFFF');
}

/**
 * Color para detalles de la línea sobre la pantalla (íconos, números de paradero, bordes): el
 * de la línea, o el de su texto si la línea es tan clara que no se vería (la 112 es blanca).
 */
export function acentoDeLinea(linea: ConColorDeLinea) {
  return esColorClaro(linea.color) ? textoDeLinea(linea) : linea.color;
}

/** Contorno del trazado en el mapa: hace visible una línea clara (amarilla o blanca). */
export function contornoDeLinea(linea: ConColorDeLinea, fondo: string) {
  return esColorClaro(linea.color) ? textoDeLinea(linea) : fondo;
}
