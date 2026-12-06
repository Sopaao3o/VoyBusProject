// Esquemas Zod de ACC-05: perfil del pasajero registrado.
const { z } = require('zod');

// Un avatar viaja como data URL para no depender de un servicio de archivos.
// Se limita el tamaño para que una foto no bloquee la base ni el cuerpo de la petición.
const FOTO_MAX_BYTES = 2 * 1024 * 1024;
const PATRON_FOTO = /^data:image\/(png|jpe?g|webp);base64,([A-Za-z0-9+/]+={0,2})$/i;

const nombre = z
  .string({ error: 'El nombre debe ser un texto' })
  .trim()
  .min(2, 'El nombre debe tener al menos 2 caracteres')
  .max(80, 'El nombre admite hasta 80 caracteres');

// ACC-05: único, sin espacios y hasta 15 caracteres alfanuméricos. Se limita a ASCII
// para que la comparación sin mayúsculas coincida con el índice lower(alias) de SQLite.
const alias = z
  .string({ error: 'El alias debe ser un texto' })
  .trim()
  .regex(
    /^[A-Za-z0-9]{1,15}$/,
    'El alias admite hasta 15 caracteres alfanuméricos, sin espacios ni símbolos',
  );

const foto = z
  .string({ error: 'La foto debe ser un texto' })
  .trim()
  .max(FOTO_MAX_BYTES * 1.4 + 100, `La foto admite hasta ${FOTO_MAX_BYTES / (1024 * 1024)} MB`)
  .superRefine((valor, ctx) => {
    const partes = PATRON_FOTO.exec(valor);
    if (!partes) {
      ctx.addIssue({
        code: 'custom',
        message: 'La foto debe ser una imagen PNG, JPG o WEBP en formato data URL',
      });
      return;
    }
    const bytes = Buffer.from(partes[2], 'base64').length;
    if (bytes === 0) {
      ctx.addIssue({ code: 'custom', message: 'La foto está vacía' });
    } else if (bytes > FOTO_MAX_BYTES) {
      ctx.addIssue({
        code: 'custom',
        message: `La foto admite hasta ${FOTO_MAX_BYTES / (1024 * 1024)} MB`,
      });
    }
  });

/** Un campo vacío equivale a quitarlo; ausente significa "no cambiar". */
const puedeQuitarse = (esquema) =>
  z.preprocess((valor) => (valor === '' ? null : valor), z.union([esquema, z.null()]).optional());

const actualizarPerfilBody = z
  .strictObject({
    nombre: nombre.optional(),
    alias: puedeQuitarse(alias),
    foto: puedeQuitarse(foto),
  })
  .superRefine((datos, ctx) => {
    if (Object.keys(datos).length === 0) {
      ctx.addIssue({
        code: 'custom',
        path: [],
        message: 'Indica al menos un cambio del perfil',
      });
    }
  });

const correoNuevo = z
  .string({ error: 'El correo electrónico debe ser un texto' })
  .trim()
  .toLowerCase()
  .pipe(z.email('El correo electrónico no es válido'));

// El correo no se cambia por PATCH: debe verificarse antes con este código.
const solicitarCorreoBody = z.strictObject({ correo: correoNuevo });

const codigoCorreoBody = z.strictObject({
  codigo: z
    .string({ error: 'El código de verificación es obligatorio' })
    .trim()
    .regex(/^\d{6}$/, 'El código de verificación debe tener 6 dígitos'),
});

module.exports = {
  actualizarPerfilBody,
  solicitarCorreoBody,
  codigoCorreoBody,
};
