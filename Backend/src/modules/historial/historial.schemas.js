// Esquemas Zod de ACC-07: filtros del historial personal. La fecha es un día completo
// (AAAA-MM-DD) y la línea se elige por su identificador.
const { z } = require('zod');

function esFechaReal(valor) {
  const fecha = new Date(`${valor}T00:00:00.000Z`);
  return !Number.isNaN(fecha.getTime()) && fecha.toISOString().slice(0, 10) === valor;
}

const fecha = z
  .string({ error: 'La fecha debe ser un texto' })
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Usa el formato AAAA-MM-DD')
  .refine(esFechaReal, 'La fecha no existe');

const lineaId = z.coerce
  .number({ error: 'La línea debe ser un número' })
  .int('La línea debe ser un número entero')
  .positive('La línea debe ser mayor que cero');

/** Un filtro vacío (?fecha=&linea_id=) se interpreta como ausente. */
const vacioComoAusente = (esquema) =>
  z.preprocess((valor) => (valor === '' ? undefined : valor), esquema.optional());

const historialQuery = z.object({
  fecha: vacioComoAusente(fecha),
  linea_id: vacioComoAusente(lineaId),
});

module.exports = { historialQuery };
