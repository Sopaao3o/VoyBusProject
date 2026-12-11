// Esquemas Zod de NTF-01: filtros de la bandeja y cambio del estado de lectura.
const { z } = require('zod');
const { TIPOS_LISTA } = require('./notificaciones.constantes');

const leida = z
  .enum(['true', 'false'], { error: 'El filtro leida debe ser true o false' })
  .transform((valor) => valor === 'true');

const listarQuery = z.strictObject({
  leida: leida.optional(),
  tipo: z
    .enum(TIPOS_LISTA, { error: `El tipo debe ser uno de: ${TIPOS_LISTA.join(', ')}` })
    .optional(),
});

const actualizarBody = z.strictObject({
  leida: z.boolean({ error: 'El campo leida debe ser true o false' }),
});

module.exports = { listarQuery, actualizarBody };
