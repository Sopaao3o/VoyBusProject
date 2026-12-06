// Esquemas Zod de ACC-06: preferencias de cuenta. Solo se aceptan los valores que la app
// soporta y los cambios son parciales: se puede ajustar una opción sin enviar las demás.
const { z } = require('zod');
const { IDIOMAS, TEMAS, NOTIFICACIONES, PRIVACIDAD } = require('./preferencias.constantes');

const opciones = (lista) => lista.map(({ valor }) => valor);
const nombres = (lista) => lista.map(({ valor }) => valor).join(', ');

const idioma = z.enum(opciones(IDIOMAS), {
  error: `El idioma debe ser uno de: ${nombres(IDIOMAS)}`,
});

const tema = z.enum(opciones(TEMAS), {
  error: `El tema debe ser uno de: ${nombres(TEMAS)}`,
});

const notificaciones = z.strictObject(
  Object.fromEntries(
    NOTIFICACIONES.map(({ tipo, nombre }) => [
      tipo,
      z.boolean({ error: `${nombre} debe ser true o false` }).optional(),
    ]),
  ),
);

const privacidad = z.strictObject(
  Object.fromEntries(
    PRIVACIDAD.map(({ clave, nombre }) => [
      clave,
      z.boolean({ error: `${nombre} debe ser true o false` }).optional(),
    ]),
  ),
);

/** true si el grupo trae al menos una opción; un objeto vacío no cuenta como cambio. */
const tieneOpciones = (grupo) => grupo !== undefined && Object.keys(grupo).length > 0;

const actualizarPreferenciasBody = z
  .strictObject({
    idioma: idioma.optional(),
    tema: tema.optional(),
    notificaciones: notificaciones.optional(),
    privacidad: privacidad.optional(),
  })
  .superRefine((datos, ctx) => {
    if (
      datos.idioma === undefined &&
      datos.tema === undefined &&
      !tieneOpciones(datos.notificaciones) &&
      !tieneOpciones(datos.privacidad)
    ) {
      ctx.addIssue({
        code: 'custom',
        path: [],
        message: 'Indica al menos una preferencia para cambiar',
      });
    }
  });

module.exports = { actualizarPreferenciasBody };
