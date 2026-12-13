// ACC-07: historial personal del pasajero registrado. Se arma con los viajes vinculados
// (vinculaciones) y las solicitudes de parada de la cuenta. Las líneas y paraderos se
// consultan sin filtrar por estado: desactivarlos no borra los registros anteriores.
const { Op } = require('sequelize');
const { HttpError, notFound } = require('../../utils/httpErrors');
const {
  TEXTO_CIERRE,
  TEXTO_TERMINO,
  NOTA_PARADERO_SOLICITADO,
  textoEstadoSolicitud,
} = require('../viajes/solicitud.constantes');

const presentarLinea = (linea) => ({
  id: linea.id,
  codigo: linea.codigo,
  nombre: linea.nombre,
  color: linea.color,
  color_texto: linea.color_texto ?? null,
  estado_servicio: linea.estado_servicio,
});

const presentarRecorrido = (recorrido) => ({
  id: recorrido.id,
  sentido: recorrido.sentido,
  activo: Boolean(recorrido.activo),
});

const presentarParadero = (paradero, orden) =>
  paradero
    ? {
        id: paradero.id,
        codigo: paradero.codigo,
        nombre: paradero.nombre,
        activo: Boolean(paradero.activo),
        orden: orden ?? null,
      }
    : null;

const presentarVinculacion = (vinculacion) => ({
  creada_en: vinculacion.creada_en,
  terminada_en: vinculacion.terminada_en ?? null,
  motivo_termino: vinculacion.motivo_termino ?? null,
  motivo_termino_texto: vinculacion.motivo_termino
    ? (TEXTO_TERMINO[vinculacion.motivo_termino] ?? null)
    : null,
  activa: vinculacion.terminada_en === null,
});

function presentarSolicitud(solicitud, orden) {
  return {
    id: solicitud.id,
    estado: solicitud.estado,
    estado_texto: textoEstadoSolicitud(solicitud),
    motivo_cierre: solicitud.motivo_cierre ?? null,
    motivo_cierre_texto: solicitud.motivo_cierre
      ? (TEXTO_CIERRE[solicitud.motivo_cierre] ?? null)
      : null,
    creada_en: solicitud.creada_en,
    cerrada_en: solicitud.cerrada_en ?? null,
    paradero: presentarParadero(solicitud.paradero, orden),
    nota: NOTA_PARADERO_SOLICITADO,
  };
}

/** @param {ReturnType<import('../../database/models').initModels>} models */
function createHistorialService(models) {
  const {
    Vinculacion,
    Viaje,
    Recorrido,
    Linea,
    Turno,
    Vehiculo,
    Paradero,
    SolicitudParada,
    RecorridoParadero,
  } = models;

  /** ACC-07: es una sección del pasajero registrado; los invitados no tienen historial. */
  function exigirPasajeroRegistrado(sesion) {
    if (!sesion?.usuarioId) {
      throw new HttpError(401, 'Falta la sesión para esta operación', {
        code: 'NO_AUTENTICADO',
      });
    }
    if (sesion.tipoAcceso === 'invitado') {
      throw new HttpError(403, 'Crea una cuenta para consultar tu historial', {
        code: 'CUENTA_INVITADA',
      });
    }
  }

  async function solicitudesDe(usuarioId, viajeIds) {
    if (viajeIds.length === 0) return [];
    return SolicitudParada.findAll({
      where: { pasajero_id: usuarioId, viaje_id: { [Op.in]: viajeIds } },
      include: [{ model: Paradero, as: 'paradero' }],
      order: [
        ['creada_en', 'DESC'],
        ['id', 'DESC'],
      ],
    });
  }

  async function ordenesDe(recorridoIds, paraderoIds) {
    if (recorridoIds.length === 0 || paraderoIds.length === 0) return new Map();
    const paradas = await RecorridoParadero.findAll({
      where: {
        recorrido_id: { [Op.in]: recorridoIds },
        paradero_id: { [Op.in]: paraderoIds },
      },
      attributes: ['recorrido_id', 'paradero_id', 'orden'],
    });
    return new Map(paradas.map((p) => [`${p.recorrido_id}:${p.paradero_id}`, p.orden]));
  }

  /** La solicitud pertenece a la vinculación si se creó mientras esta estaba vigente. */
  function dentroDelPeriodo(vinculacion, solicitud) {
    if (solicitud.creada_en < vinculacion.creada_en) return false;
    return !vinculacion.terminada_en || solicitud.creada_en <= vinculacion.terminada_en;
  }

  function presentarRegistro(vinculacion, solicitudes, ordenes) {
    const { linea } = vinculacion.viaje.recorrido;
    const { recorrido } = vinculacion.viaje;
    const presentadas = solicitudes.map((solicitud) =>
      presentarSolicitud(
        solicitud,
        ordenes.get(`${recorrido.id}:${solicitud.paradero_id}`) ?? null,
      ),
    );
    const ultima = presentadas[0] ?? null;

    return {
      id: vinculacion.id,
      fecha: vinculacion.creada_en,
      linea: presentarLinea(linea),
      recorrido: presentarRecorrido(recorrido),
      paradero_solicitado: ultima?.paradero ?? null,
      solicitud: ultima,
      solicitudes: presentadas,
      total_solicitudes: presentadas.length,
      vinculacion: presentarVinculacion(vinculacion),
      aclaracion: NOTA_PARADERO_SOLICITADO,
    };
  }

  async function armarRegistros(usuarioId, vinculaciones) {
    if (vinculaciones.length === 0) return [];

    const viajeIds = [...new Set(vinculaciones.map((v) => v.viaje_id))];
    const solicitudes = await solicitudesDe(usuarioId, viajeIds);
    const recorridoIds = [...new Set(vinculaciones.map((v) => v.viaje.recorrido.id))];
    const paraderoIds = [...new Set(solicitudes.map((s) => s.paradero_id))];
    const ordenes = await ordenesDe(recorridoIds, paraderoIds);

    const porViaje = new Map();
    for (const solicitud of solicitudes) {
      if (!porViaje.has(solicitud.viaje_id)) porViaje.set(solicitud.viaje_id, []);
      porViaje.get(solicitud.viaje_id).push(solicitud);
    }

    return vinculaciones.map((vinculacion) => {
      const delViaje = porViaje.get(vinculacion.viaje_id) ?? [];
      const delPeriodo = delViaje.filter((s) => dentroDelPeriodo(vinculacion, s));
      return presentarRegistro(vinculacion, delPeriodo, ordenes);
    });
  }

  return {
    /**
     * Viajes vinculados de la cuenta, del más reciente al más antiguo. Cada registro trae
     * todas sus solicitudes de parada; el resumen usa la más reciente.
     * @param {{ fecha?: string, linea_id?: number }} filtros
     */
    async listar(sesion, { fecha, linea_id: lineaId } = {}) {
      exigirPasajeroRegistrado(sesion);

      const vinculaciones = await Vinculacion.findAll({
        where: { pasajero_id: sesion.usuarioId },
        include: [
          {
            model: Viaje,
            as: 'viaje',
            required: true,
            include: [
              {
                model: Recorrido,
                as: 'recorrido',
                required: true,
                include: [{ model: Linea, as: 'linea', required: true }],
              },
            ],
          },
        ],
        order: [
          ['creada_en', 'DESC'],
          ['id', 'DESC'],
        ],
      });

      const filtradas = vinculaciones.filter((vinculacion) => {
        if (fecha && vinculacion.creada_en.slice(0, 10) !== fecha) return false;
        if (lineaId && vinculacion.viaje.recorrido.linea.id !== lineaId) return false;
        return true;
      });

      return armarRegistros(sesion.usuarioId, filtradas);
    },

    /** Detalle de un viaje del historial, solo si pertenece a la cuenta. */
    async detalle(sesion, id) {
      exigirPasajeroRegistrado(sesion);

      const vinculacion = await Vinculacion.findOne({
        where: { id, pasajero_id: sesion.usuarioId },
        include: [
          {
            model: Viaje,
            as: 'viaje',
            required: true,
            include: [
              {
                model: Recorrido,
                as: 'recorrido',
                required: true,
                include: [{ model: Linea, as: 'linea', required: true }],
              },
              { model: Turno, as: 'turno', include: [{ model: Vehiculo, as: 'vehiculo' }] },
            ],
          },
        ],
      });
      if (!vinculacion) throw notFound('El registro de historial no existe');

      const [registro] = await armarRegistros(sesion.usuarioId, [vinculacion]);
      const { viaje } = vinculacion;

      return {
        ...registro,
        viaje: {
          id: viaje.id,
          estado: viaje.estado,
          inicio_planificado: viaje.inicio_planificado,
          termino_planificado: viaje.termino_planificado,
          inicio_real: viaje.inicio_real ?? null,
          termino_real: viaje.termino_real ?? null,
          ultimo_orden_superado: viaje.ultimo_orden_superado,
        },
        vehiculo: viaje.turno?.vehiculo
          ? {
              id: viaje.turno.vehiculo.id,
              identificador: viaje.turno.vehiculo.identificador,
              patente: viaje.turno.vehiculo.patente,
            }
          : null,
      };
    },
  };
}

module.exports = { createHistorialService };
