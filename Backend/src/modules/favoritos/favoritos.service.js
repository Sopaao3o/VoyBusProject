// RED-02 / ACC-05: líneas y paraderos favoritos de los pasajeros registrados. Se conservan
// entre sesiones y desde el perfil se pueden consultar y quitar.
const { UniqueConstraintError } = require('sequelize');
const { HttpError, notFound } = require('../../utils/httpErrors');

/** @param {ReturnType<import('../../database/models').initModels>} models */
function createFavoritosService({ Favorito, Paradero, Linea }) {
  /** Los invitados tienen una cuenta temporal: no pueden guardar favoritos. */
  function exigirRegistrado(sesion) {
    if (sesion.tipoAcceso === 'invitado') {
      throw new HttpError(403, 'Crea una cuenta para guardar favoritos', {
        code: 'CUENTA_INVITADA',
      });
    }
  }

  async function paraderoActivo(id) {
    const paradero = await Paradero.findOne({ where: { id, activo: 1 } });
    if (!paradero) throw notFound('El paradero no existe o no está disponible');
    return paradero;
  }

  async function lineaExistente(id) {
    const linea = await Linea.findByPk(id);
    if (!linea) throw notFound('La línea no existe');
    return linea;
  }

  return {
    /** Paraderos favoritos del pasajero, por nombre. Los que se desactivaron no se muestran. */
    async listarParaderos(sesion) {
      exigirRegistrado(sesion);
      const favoritos = await Favorito.findAll({
        where: { usuario_id: sesion.usuarioId },
        include: [{ model: Paradero, as: 'paradero', where: { activo: 1 } }],
      });
      return favoritos
        .map(({ paradero: p }) => ({
          id: p.id,
          codigo: p.codigo,
          nombre: p.nombre,
          latitud: p.latitud,
          longitud: p.longitud,
        }))
        .sort((a, b) => a.nombre.localeCompare(b.nombre));
    },

    /** Guarda el paradero como favorito. Repetirlo no falla ni lo duplica. */
    async agregarParadero(sesion, paraderoId) {
      exigirRegistrado(sesion);
      await paraderoActivo(paraderoId);
      try {
        await Favorito.findOrCreate({
          where: { usuario_id: sesion.usuarioId, paradero_id: paraderoId },
        });
      } catch (err) {
        // Dos toques seguidos: el índice único de la base deja pasar solo uno.
        if (!(err instanceof UniqueConstraintError)) throw err;
      }
      return { paradero_id: paraderoId, favorito: true };
    },

    /** Quita el paradero de los favoritos. Si no estaba, tampoco falla. */
    async quitarParadero(sesion, paraderoId) {
      exigirRegistrado(sesion);
      await Favorito.destroy({ where: { usuario_id: sesion.usuarioId, paradero_id: paraderoId } });
      return { paradero_id: paraderoId, favorito: false };
    },

    /** Líneas favoritas del pasajero, por código. */
    async listarLineas(sesion) {
      exigirRegistrado(sesion);
      const favoritos = await Favorito.findAll({
        where: { usuario_id: sesion.usuarioId },
        include: [{ model: Linea, as: 'linea' }],
      });
      return favoritos
        .filter(({ linea }) => linea)
        .map(({ linea: l }) => ({
          id: l.id,
          codigo: l.codigo,
          nombre: l.nombre,
          color: l.color,
          color_texto: l.color_texto ?? null,
          estado_servicio: l.estado_servicio,
        }))
        .sort((a, b) => a.codigo.localeCompare(b.codigo, 'es'));
    },

    /** Guarda la línea como favorita. Repetirlo no falla ni la duplica. */
    async agregarLinea(sesion, lineaId) {
      exigirRegistrado(sesion);
      await lineaExistente(lineaId);
      try {
        await Favorito.findOrCreate({
          where: { usuario_id: sesion.usuarioId, linea_id: lineaId },
        });
      } catch (err) {
        if (!(err instanceof UniqueConstraintError)) throw err;
      }
      return { linea_id: lineaId, favorito: true };
    },

    /** Quita la línea de los favoritos. Si no estaba, tampoco falla. */
    async quitarLinea(sesion, lineaId) {
      exigirRegistrado(sesion);
      await Favorito.destroy({ where: { usuario_id: sesion.usuarioId, linea_id: lineaId } });
      return { linea_id: lineaId, favorito: false };
    },
  };
}

module.exports = { createFavoritosService };
