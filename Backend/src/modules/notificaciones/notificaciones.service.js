// NTF-01: bandeja de avisos dentro de la app para el pasajero (registrado o invitado).
//
// Los avisos se calculan con el estado real del viaje y de la red cada vez que se consulta la
// bandeja. Cada hecho tiene una `clave_evento` y el índice único (usuario_id, clave_evento)
// garantiza que el mismo evento no genere avisos duplicados, aunque se consulte muchas veces.
const { Op, UniqueConstraintError } = require('sequelize');
const { HttpError, notFound } = require('../../utils/httpErrors');
const { TIPOS, PREFERENCIA_POR_TIPO } = require('./notificaciones.constantes');

/** @param {ReturnType<import('../../database/models').initModels>} models */
function createNotificacionesService(models, { ahora = () => new Date() } = {}) {
  const {
    sequelize,
    Usuario,
    Linea,
    Recorrido,
    RecorridoParadero,
    Paradero,
    Turno,
    Vehiculo,
    Viaje,
    Incidencia,
    SolicitudParada,
    Vinculacion,
    Favorito,
    PreferenciaUsuario,
    Notificacion,
  } = models;

  const ahoraISO = () => ahora().toISOString();

  async function exigirPasajero(sesion, transaction) {
    if (!sesion?.usuarioId) {
      throw new HttpError(401, 'Falta la sesión para consultar tus avisos', {
        code: 'NO_AUTENTICADO',
      });
    }
    const usuario = await Usuario.findByPk(sesion.usuarioId, { transaction });
    if (!usuario || usuario.rol !== 'pasajero') {
      throw new HttpError(403, 'Esta acción es solo para pasajeros');
    }
    if (usuario.estado !== 'habilitado') {
      throw new HttpError(403, 'Tu cuenta no está habilitada');
    }
    return usuario;
  }

  /** Preferencias de ACC-06. Los invitados no las tienen: reciben los avisos de su viaje. */
  async function preferenciasDe(usuario, transaction) {
    if (usuario.tipo_acceso === 'invitado') return null;
    return PreferenciaUsuario.findByPk(usuario.id, { transaction });
  }

  function permiteAviso(preferencias, tipo) {
    if (!preferencias) return true;
    const columna = PREFERENCIA_POR_TIPO[tipo];
    return columna ? Boolean(preferencias[columna]) : true;
  }

  /**
   * Guarda el aviso una sola vez. Si dos peticiones generan el mismo evento a la vez, el
   * índice único deja pasar solo una y aquí se ignora el choque.
   */
  async function avisar(datos, transaction) {
    try {
      await Notificacion.findOrCreate({
        where: { usuario_id: datos.usuario_id, clave_evento: datos.clave_evento },
        defaults: {
          usuario_id: datos.usuario_id,
          tipo: datos.tipo,
          mensaje: datos.mensaje,
          creada_en: datos.creada_en,
          clave_evento: datos.clave_evento,
          viaje_id: datos.viaje_id ?? null,
          linea_id: datos.linea_id ?? null,
          solicitud_parada_id: datos.solicitud_parada_id ?? null,
          incidencia_id: datos.incidencia_id ?? null,
        },
        transaction,
      });
    } catch (error) {
      // Carrera entre dos consultas: otra petición ya insertó el mismo evento.
      if (!(error instanceof UniqueConstraintError)) throw error;
    }
  }

  /**
   * ¿El destino quedó sin alcanzar cuando el viaje terminó? Si el destino es el último
   * paradero, se considera alcanzado cuando el vehículo superó el penúltimo (el sistema no
   * marca el último como «superado»); en cualquier otro caso, debe haberlo superado.
   */
  async function destinoSinAlcanzar(viaje, solicitud, transaction) {
    if (solicitud.motivo_cierre === 'pasajero_desvinculado') return false;
    if (solicitud.motivo_cierre === 'paradero_superado') return false;

    const parada = await RecorridoParadero.findOne({
      where: { recorrido_id: viaje.recorrido_id, paradero_id: solicitud.paradero_id },
      transaction,
    });
    if (!parada) return true;
    const ultima = await RecorridoParadero.findOne({
      where: { recorrido_id: viaje.recorrido_id },
      order: [['orden', 'DESC']],
      transaction,
    });
    if (!ultima) return true;
    if (parada.orden === ultima.orden) {
      return viaje.ultimo_orden_superado < ultima.orden - 1;
    }
    return viaje.ultimo_orden_superado < parada.orden;
  }

  /** Avisos del viaje actual y de los viajes que terminaron sin llegar al destino. */
  async function avisosDelViaje(usuario, preferencias, transaction) {
    // Los invitados solo reciben los avisos de su viaje actual: la última vinculación, que
    // puede ser la que acaba de terminar antes de llegar al destino.
    const soloActual = usuario.tipo_acceso === 'invitado';
    const opciones = {
      where: { pasajero_id: usuario.id },
      include: [
        {
          model: Viaje,
          as: 'viaje',
          include: [
            {
              model: Recorrido,
              as: 'recorrido',
              include: [{ model: Linea, as: 'linea' }],
            },
            {
              model: Turno,
              as: 'turno',
              include: [{ model: Vehiculo, as: 'vehiculo' }],
            },
          ],
        },
      ],
      order: [['id', soloActual ? 'DESC' : 'ASC']],
      transaction,
    };
    if (soloActual) opciones.limit = 1;
    const vinculaciones = await Vinculacion.findAll(opciones);

    for (const vinculacion of vinculaciones) {
      const viaje = vinculacion.viaje;
      if (!viaje) continue;

      const solicitud = await SolicitudParada.findOne({
        where: { viaje_id: viaje.id, pasajero_id: usuario.id },
        include: [{ model: Paradero, as: 'paradero' }],
        order: [['id', 'DESC']],
        transaction,
      });

      // 1. El paradero de destino es el siguiente.
      if (
        viaje.estado === 'en_curso' &&
        !vinculacion.terminada_en &&
        solicitud?.estado === 'proxima' &&
        permiteAviso(preferencias, TIPOS.PARADA_PROXIMA)
      ) {
        await avisar(
          {
            usuario_id: usuario.id,
            tipo: TIPOS.PARADA_PROXIMA,
            mensaje: `Tu parada de destino, ${solicitud.paradero.nombre}, es la siguiente.`,
            creada_en: ahoraISO(),
            clave_evento: `solicitud:${solicitud.id}:proxima`,
            viaje_id: viaje.id,
            solicitud_parada_id: solicitud.id,
          },
          transaction,
        );
      }

      // 2. El viaje terminó antes de llegar al destino.
      if (
        viaje.estado === 'finalizado' &&
        vinculacion.motivo_termino !== 'desvinculado' &&
        solicitud &&
        permiteAviso(preferencias, TIPOS.VIAJE_FINALIZADO_ANTES_DESTINO) &&
        (await destinoSinAlcanzar(viaje, solicitud, transaction))
      ) {
        const linea = viaje.recorrido?.linea;
        await avisar(
          {
            usuario_id: usuario.id,
            tipo: TIPOS.VIAJE_FINALIZADO_ANTES_DESTINO,
            mensaje: `El viaje de la línea ${linea?.codigo ?? ''} finalizó antes de llegar a tu destino, ${solicitud.paradero.nombre}.`,
            creada_en: viaje.termino_real ?? ahoraISO(),
            clave_evento: `solicitud:${solicitud.id}:viaje_finalizado`,
            viaje_id: viaje.id,
            solicitud_parada_id: solicitud.id,
          },
          transaction,
        );
      }

      // 3. Incidencia que afecta el recorrido durante ese turno.
      if (permiteAviso(preferencias, TIPOS.INCIDENCIA_RECORRIDO)) {
        const turno = viaje.turno;
        const desde = turno?.inicio_real ?? turno?.inicio_planificado ?? vinculacion.creada_en;
        const hasta = vinculacion.terminada_en ?? ahoraISO();
        const condiciones = [
          { fecha: { [Op.gte]: desde, [Op.lte]: hasta } },
          {
            [Op.or]: [
              { turno_id: viaje.turno_id },
              ...(turno?.vehiculo_id ? [{ vehiculo_id: turno.vehiculo_id }] : []),
            ],
          },
        ];
        const incidencias = await Incidencia.findAll({
          // Solo las incidencias del recorrido: las del vehículo no son un aviso de NTF-01.
          where: { tipo: 'recorrido', [Op.and]: condiciones },
          order: [
            ['fecha', 'ASC'],
            ['id', 'ASC'],
          ],
          transaction,
        });
        for (const incidencia of incidencias) {
          await avisar(
            {
              usuario_id: usuario.id,
              tipo: TIPOS.INCIDENCIA_RECORRIDO,
              mensaje: `Hay una incidencia en tu recorrido: ${incidencia.descripcion}.`,
              creada_en: incidencia.fecha,
              clave_evento: `incidencia:${incidencia.id}:viaje:${viaje.id}`,
              viaje_id: viaje.id,
              incidencia_id: incidencia.id,
            },
            transaction,
          );
        }
      }
    }
  }

  /** Avisos de líneas favoritas suspendidas. Solo las cuentas registradas tienen favoritos. */
  async function avisosDeFavoritos(usuario, preferencias, transaction) {
    if (usuario.tipo_acceso === 'invitado') return;
    if (!permiteAviso(preferencias, TIPOS.LINEA_FAVORITA_SUSPENDIDA)) return;

    const favoritos = await Favorito.findAll({
      where: { usuario_id: usuario.id, linea_id: { [Op.ne]: null } },
      include: [
        {
          model: Linea,
          as: 'linea',
          required: true,
          where: { estado_servicio: 'suspendida' },
        },
      ],
      transaction,
    });

    for (const favorito of favoritos) {
      const linea = favorito.linea;
      await avisar(
        {
          usuario_id: usuario.id,
          tipo: TIPOS.LINEA_FAVORITA_SUSPENDIDA,
          mensaje: `La línea favorita ${linea.codigo} (${linea.nombre}) está suspendida.`,
          creada_en: ahoraISO(),
          clave_evento: `linea:${linea.id}:suspendida`,
          linea_id: linea.id,
        },
        transaction,
      );
    }
  }

  /** Calcula los avisos pendientes de guardar para la cuenta. */
  async function generar(usuario, transaction) {
    const preferencias = await preferenciasDe(usuario, transaction);
    await avisosDelViaje(usuario, preferencias, transaction);
    await avisosDeFavoritos(usuario, preferencias, transaction);
  }

  function incluirRelacionados() {
    return [
      {
        model: Viaje,
        as: 'viaje',
        include: [
          {
            model: Recorrido,
            as: 'recorrido',
            include: [{ model: Linea, as: 'linea' }],
          },
          {
            model: Turno,
            as: 'turno',
            include: [{ model: Vehiculo, as: 'vehiculo' }],
          },
        ],
      },
      { model: Linea, as: 'linea' },
      {
        model: SolicitudParada,
        as: 'solicitud',
        include: [{ model: Paradero, as: 'paradero' }],
      },
      { model: Incidencia, as: 'incidencia' },
    ];
  }

  /** Datos públicos del aviso, con el viaje o la línea que se puede consultar al abrirlo. */
  function presentar(notificacion) {
    const viaje = notificacion.viaje;
    const linea = notificacion.linea;
    const destino = notificacion.solicitud?.paradero;

    return {
      id: notificacion.id,
      tipo: notificacion.tipo,
      mensaje: notificacion.mensaje,
      creada_en: notificacion.creada_en,
      leida: Boolean(notificacion.leida),
      viaje_id: notificacion.viaje_id ?? null,
      linea_id: notificacion.linea_id ?? null,
      solicitud_parada_id: notificacion.solicitud_parada_id ?? null,
      incidencia_id: notificacion.incidencia_id ?? null,
      viaje: viaje
        ? {
            id: viaje.id,
            estado: viaje.estado,
            inicio_real: viaje.inicio_real ?? null,
            termino_real: viaje.termino_real ?? null,
            linea: viaje.recorrido?.linea
              ? {
                  id: viaje.recorrido.linea.id,
                  codigo: viaje.recorrido.linea.codigo,
                  nombre: viaje.recorrido.linea.nombre,
                  color: viaje.recorrido.linea.color,
                }
              : null,
            recorrido: viaje.recorrido
              ? { id: viaje.recorrido.id, sentido: viaje.recorrido.sentido }
              : null,
            vehiculo: viaje.turno?.vehiculo
              ? {
                  id: viaje.turno.vehiculo.id,
                  identificador: viaje.turno.vehiculo.identificador,
                  patente: viaje.turno.vehiculo.patente,
                }
              : null,
            destino: destino
              ? { id: destino.id, codigo: destino.codigo, nombre: destino.nombre }
              : null,
          }
        : null,
      linea: linea
        ? {
            id: linea.id,
            codigo: linea.codigo,
            nombre: linea.nombre,
            color: linea.color,
            estado_servicio: linea.estado_servicio,
          }
        : null,
      relacionado: notificacion.viaje_id
        ? { tipo: 'viaje', id: notificacion.viaje_id }
        : notificacion.linea_id
          ? { tipo: 'linea', id: notificacion.linea_id }
          : null,
    };
  }

  return {
    /** Bandeja completa (o filtrada) del pasajero, con los eventos nuevos ya incorporados. */
    async listar(sesion, { leida, tipo } = {}) {
      return sequelize.transaction(async (transaction) => {
        const usuario = await exigirPasajero(sesion, transaction);
        await generar(usuario, transaction);

        const where = { usuario_id: usuario.id };
        if (leida !== undefined) where.leida = leida ? 1 : 0;
        if (tipo) where.tipo = tipo;

        const notificaciones = await Notificacion.findAll({
          where,
          include: incluirRelacionados(),
          order: [
            ['creada_en', 'DESC'],
            ['id', 'DESC'],
          ],
          transaction,
        });
        const noLeidas = await Notificacion.count({
          where: { usuario_id: usuario.id, leida: 0 },
          transaction,
        });
        return {
          notificaciones: notificaciones.map(presentar),
          total: notificaciones.length,
          no_leidas: noLeidas,
        };
      });
    },

    /** Un aviso propio, con el viaje o la línea relacionada. */
    async obtener(sesion, id) {
      return sequelize.transaction(async (transaction) => {
        const usuario = await exigirPasajero(sesion, transaction);
        await generar(usuario, transaction);
        const notificacion = await Notificacion.findOne({
          where: { id, usuario_id: usuario.id },
          include: incluirRelacionados(),
          transaction,
        });
        if (!notificacion) throw notFound('El aviso no existe');
        return presentar(notificacion);
      });
    },

    /** Marca un aviso como leído o no leído. Un aviso de otra cuenta responde 404. */
    async actualizar(sesion, id, { leida }) {
      return sequelize.transaction(async (transaction) => {
        const usuario = await exigirPasajero(sesion, transaction);
        const notificacion = await Notificacion.findOne({
          where: { id, usuario_id: usuario.id },
          transaction,
        });
        if (!notificacion) throw notFound('El aviso no existe');
        await notificacion.update({ leida: leida ? 1 : 0 }, { transaction });
        await notificacion.reload({ include: incluirRelacionados(), transaction });
        return presentar(notificacion);
      });
    },

    /** Marca como leídos todos los avisos de la cuenta. */
    async marcarTodasLeidas(sesion) {
      return sequelize.transaction(async (transaction) => {
        const usuario = await exigirPasajero(sesion, transaction);
        await generar(usuario, transaction);
        const [actualizadas] = await Notificacion.update(
          { leida: 1 },
          { where: { usuario_id: usuario.id, leida: 0 }, transaction },
        );
        return { actualizadas };
      });
    },
  };
}

module.exports = { createNotificacionesService };
