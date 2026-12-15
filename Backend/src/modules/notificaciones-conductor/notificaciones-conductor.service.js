// NTF-02: bandeja de avisos para el conductor.
//
// Igual que NTF-01, los avisos se calculan con el estado real de la operación cada vez que se
// consulta la bandeja y quedan guardados en `notificaciones`. Cada hecho tiene una
// `clave_evento`; el índice único (usuario_id, clave_evento) evita duplicados. En particular,
// una pérdida persistente de GPS o conexión conserva la misma clave mientras no llegue una
// ubicación nueva, así que no genera avisos repetidos.
const { Op } = require('sequelize');
const { HttpError, notFound } = require('../../utils/httpErrors');
const { guardarAviso } = require('../notificaciones/guardar-aviso');
const {
  TIPOS,
  TIPOS_LISTA,
  UMBRAL_TURNO_PROXIMO_MIN,
  UMBRAL_SIN_REPORTE_S,
  VENTANA_TURNOS_HORAS,
  VENTANA_AVISOS_DIAS,
  VENTANA_PREVIA_TURNO_HORAS,
} = require('./notificaciones-conductor.constantes');

const MS_POR_HORA = 60 * 60 * 1000;

/**
 * @param {ReturnType<import('../../database/models').initModels>} models
 * @param {{ ahora?: () => Date }} [opciones] `ahora` permite controlar el reloj en las pruebas
 */
function createNotificacionesConductorService(models, { ahora = () => new Date() } = {}) {
  const {
    sequelize,
    Usuario,
    Turno,
    Viaje,
    Recorrido,
    Linea,
    Vehiculo,
    Incidencia,
    HistorialEstadoVehiculo,
    UbicacionVehiculo,
    CambioTurno,
    Notificacion,
  } = models;

  const ahoraMs = () => ahora().getTime();
  const ahoraISO = () => ahora().toISOString();
  const haceHoras = (horas) => new Date(ahoraMs() - horas * MS_POR_HORA).toISOString();
  const horaDe = (iso) => (typeof iso === 'string' ? iso.slice(11, 16) : '');

  /** Comprueba que quien consulta es un conductor habilitado. */
  async function exigirConductor(sesion, transaction) {
    if (!sesion?.usuarioId) {
      throw new HttpError(401, 'Falta la sesión para consultar tus avisos', {
        code: 'NO_AUTENTICADO',
      });
    }
    const usuario = await Usuario.findByPk(sesion.usuarioId, { transaction });
    if (!usuario || usuario.rol !== 'conductor') {
      throw new HttpError(403, 'Esta acción es solo para conductores');
    }
    if (usuario.estado !== 'habilitado') {
      throw new HttpError(403, 'Tu cuenta de conductor no está habilitada');
    }
    return usuario;
  }

  /** Turnos próximos o recién terminados: alcanzan para generar los avisos de la jornada. */
  async function turnosDeLaJornada(usuario, transaction) {
    return Turno.findAll({
      where: {
        conductor_id: usuario.id,
        termino_planificado: { [Op.gte]: haceHoras(VENTANA_TURNOS_HORAS) },
      },
      include: [{ model: Vehiculo, as: 'vehiculo' }],
      order: [['inicio_planificado', 'ASC']],
      transaction,
    });
  }

  function dentroDelTurno(fecha, turno, margenPrevioMs = 0) {
    const momento = Date.parse(fecha);
    const inicio = Date.parse(turno.inicio_planificado) - margenPrevioMs;
    const termino = Date.parse(turno.termino_planificado);
    return (
      Number.isFinite(momento) &&
      Number.isFinite(inicio) &&
      Number.isFinite(termino) &&
      momento >= inicio &&
      momento <= termino
    );
  }

  /** Aviso cuando falta poco para el inicio de un turno programado. */
  async function avisosDeTurnoProximo(usuario, turnos, transaction) {
    const limite = ahoraMs() + UMBRAL_TURNO_PROXIMO_MIN * 60 * 1000;
    for (const turno of turnos) {
      if (turno.estado !== 'programado') continue;
      const inicio = Date.parse(turno.inicio_planificado);
      if (!Number.isFinite(inicio) || inicio < ahoraMs() || inicio > limite) continue;

      const minutos = Math.max(0, Math.ceil((inicio - ahoraMs()) / 60000));
      const cuando = minutos <= 0 ? 'ahora' : `en ${minutos} minuto${minutos === 1 ? '' : 's'}`;
      const vehiculo = turno.vehiculo?.identificador
        ? ` Vehículo asignado: ${turno.vehiculo.identificador}.`
        : '';
      await guardarAviso(
        Notificacion,
        {
          usuario_id: usuario.id,
          tipo: TIPOS.TURNO_PROXIMO,
          mensaje: `Tu turno comienza ${cuando}, a las ${horaDe(turno.inicio_planificado)}.${vehiculo}`,
          creada_en: ahoraISO(),
          clave_evento: `turno:${turno.id}:proximo`,
          turno_id: turno.id,
          vehiculo_id: turno.vehiculo_id,
        },
        transaction,
      );
    }
  }

  /** Aviso por cada modificación registrada de un turno, indicando qué información cambió. */
  async function avisosDeCambiosDeAsignacion(usuario, transaction) {
    const cambios = await CambioTurno.findAll({
      where: {
        conductor_id: usuario.id,
        fecha: { [Op.gte]: haceHoras(VENTANA_AVISOS_DIAS * 24) },
      },
      include: [{ model: Turno, as: 'turno' }],
      order: [
        ['fecha', 'DESC'],
        ['id', 'DESC'],
      ],
      limit: 100,
      transaction,
    });

    for (const cambio of cambios) {
      let detalle;
      try {
        detalle = JSON.parse(cambio.cambios);
      } catch {
        detalle = [];
      }
      const etiquetas = detalle.map((c) => c.etiqueta).filter(Boolean);
      const resumen = etiquetas.length > 0 ? `: ${etiquetas.join(', ')}` : '';

      let mensaje;
      if (cambio.accion === 'retirado') {
        mensaje = `Tu turno fue reasignado a otro conductor${resumen}.`;
      } else if (cambio.accion === 'asignado') {
        mensaje = `Se te asignó un turno${resumen}.`;
      } else {
        mensaje = `Se modificó tu turno${resumen}.`;
      }

      await guardarAviso(
        Notificacion,
        {
          usuario_id: usuario.id,
          tipo: TIPOS.CAMBIO_ASIGNACION,
          mensaje,
          creada_en: cambio.fecha,
          clave_evento: `cambio_turno:${cambio.id}`,
          turno_id: cambio.turno_id,
          vehiculo_id: cambio.turno?.vehiculo_id ?? null,
          cambio_turno_id: cambio.id,
        },
        transaction,
      );
    }
  }

  /** Incidencias del recorrido ocurridas en los turnos del conductor o en su vehículo. */
  async function avisosDeIncidencias(usuario, turnos, transaction) {
    if (turnos.length === 0) return;
    const turnoIds = turnos.map((t) => t.id);
    const vehiculoIds = [...new Set(turnos.map((t) => t.vehiculo_id))];
    const condiciones = [{ turno_id: { [Op.in]: turnoIds } }];
    if (vehiculoIds.length > 0) {
      condiciones.push({
        vehiculo_id: { [Op.in]: vehiculoIds },
        fecha: { [Op.gte]: haceHoras(VENTANA_AVISOS_DIAS * 24) },
      });
    }

    const incidencias = await Incidencia.findAll({
      where: { tipo: 'recorrido', [Op.or]: condiciones },
      order: [
        ['fecha', 'DESC'],
        ['id', 'DESC'],
      ],
      limit: 100,
      transaction,
    });

    for (const incidencia of incidencias) {
      const turno =
        turnos.find((t) => t.id === incidencia.turno_id) ??
        turnos.find(
          (t) => t.vehiculo_id === incidencia.vehiculo_id && dentroDelTurno(incidencia.fecha, t),
        );
      if (!turno) continue;

      await guardarAviso(
        Notificacion,
        {
          usuario_id: usuario.id,
          tipo: TIPOS.INCIDENCIA_RECORRIDO,
          mensaje: `Hay una incidencia en tu recorrido: ${incidencia.descripcion}.`,
          creada_en: incidencia.fecha,
          clave_evento: `incidencia:${incidencia.id}:conductor:${usuario.id}`,
          turno_id: turno.id,
          vehiculo_id: incidencia.vehiculo_id,
          incidencia_id: incidencia.id,
        },
        transaction,
      );
    }
  }

  /** Aviso único por episodio de GPS o conexión perdida durante un viaje en curso. */
  async function avisosDeGps(usuario, turnos, transaction) {
    for (const turno of turnos) {
      if (turno.estado !== 'en_curso') continue;
      const viaje = await Viaje.findOne({
        where: { turno_id: turno.id, estado: 'en_curso' },
        order: [['orden_en_turno', 'DESC']],
        transaction,
      });
      if (!viaje) continue;

      const ultima = await UbicacionVehiculo.findOne({
        where: { viaje_id: viaje.id },
        order: [
          ['registrado_en', 'DESC'],
          ['id', 'DESC'],
        ],
        transaction,
      });
      const referencia = ultima?.registrado_en ?? viaje.inicio_real ?? viaje.inicio_planificado;
      const desde = Date.parse(referencia);
      if (!Number.isFinite(desde)) continue;
      if (ahoraMs() - desde < UMBRAL_SIN_REPORTE_S * 1000) continue;

      const minutos = Math.max(1, Math.floor((ahoraMs() - desde) / 60000));
      await guardarAviso(
        Notificacion,
        {
          usuario_id: usuario.id,
          tipo: TIPOS.PERDIDA_GPS_CONEXION,
          mensaje: `No se recibe la ubicación GPS ni la conexión del vehículo desde hace ${minutos} minuto${minutos === 1 ? '' : 's'}.`,
          creada_en: ahoraISO(),
          // La referencia no cambia mientras no llegue una ubicación nueva: el mismo episodio
          // no vuelve a avisar aunque se consulte la bandeja muchas veces.
          clave_evento: `viaje:${viaje.id}:sin_reporte:${referencia}`,
          viaje_id: viaje.id,
          turno_id: turno.id,
          vehiculo_id: turno.vehiculo_id,
        },
        transaction,
      );
    }
  }

  /** Cambios de estado del vehículo asignado cerca del turno del conductor. */
  async function avisosDeEstadoVehiculo(usuario, turnos, transaction) {
    const vehiculoIds = [...new Set(turnos.map((t) => t.vehiculo_id))];
    if (vehiculoIds.length === 0) return;

    const historial = await HistorialEstadoVehiculo.findAll({
      where: {
        vehiculo_id: { [Op.in]: vehiculoIds },
        fecha: { [Op.gte]: haceHoras(VENTANA_AVISOS_DIAS * 24) },
      },
      include: [{ model: Vehiculo, as: 'vehiculo' }],
      order: [
        ['fecha', 'DESC'],
        ['id', 'DESC'],
      ],
      limit: 100,
      transaction,
    });

    const margenPrevio = VENTANA_PREVIA_TURNO_HORAS * MS_POR_HORA;
    for (const cambio of historial) {
      const turno = turnos.find(
        (t) =>
          t.vehiculo_id === cambio.vehiculo_id && dentroDelTurno(cambio.fecha, t, margenPrevio),
      );
      if (!turno) continue;

      const vehiculo = cambio.vehiculo;
      const identificacion = vehiculo
        ? `${vehiculo.identificador} (${vehiculo.patente})`
        : `#${cambio.vehiculo_id}`;
      const motivo = cambio.motivo ? ` Motivo: ${cambio.motivo}.` : '';
      await guardarAviso(
        Notificacion,
        {
          usuario_id: usuario.id,
          tipo: TIPOS.CAMBIO_ESTADO_VEHICULO,
          mensaje: `El estado del vehículo ${identificacion} cambió de ${cambio.estado_anterior} a ${cambio.estado_nuevo}.${motivo}`,
          creada_en: cambio.fecha,
          clave_evento: `historial_vehiculo:${cambio.id}:conductor:${usuario.id}`,
          turno_id: turno.id,
          vehiculo_id: cambio.vehiculo_id,
          historial_estado_vehiculo_id: cambio.id,
        },
        transaction,
      );
    }
  }

  /** Calcula y guarda los avisos nuevos del conductor. */
  async function generar(usuario, transaction) {
    const turnos = await turnosDeLaJornada(usuario, transaction);
    await avisosDeTurnoProximo(usuario, turnos, transaction);
    await avisosDeCambiosDeAsignacion(usuario, transaction);
    await avisosDeIncidencias(usuario, turnos, transaction);
    await avisosDeGps(usuario, turnos, transaction);
    await avisosDeEstadoVehiculo(usuario, turnos, transaction);
  }

  function incluirRelacionados() {
    return [
      {
        model: Turno,
        as: 'turno',
        include: [
          { model: Vehiculo, as: 'vehiculo' },
          {
            model: Viaje,
            as: 'viajes',
            include: [
              {
                model: Recorrido,
                as: 'recorrido',
                include: [{ model: Linea, as: 'linea' }],
              },
            ],
          },
        ],
      },
      { model: Vehiculo, as: 'vehiculo' },
      { model: Incidencia, as: 'incidencia' },
      {
        model: HistorialEstadoVehiculo,
        as: 'cambioVehiculo',
        include: [{ model: Usuario, as: 'responsable', attributes: ['id', 'nombre_visible'] }],
      },
      { model: CambioTurno, as: 'cambioTurno' },
      { model: Viaje, as: 'viaje' },
    ];
  }

  function presentarVehiculo(vehiculo) {
    return vehiculo
      ? {
          id: vehiculo.id,
          identificador: vehiculo.identificador,
          patente: vehiculo.patente,
          estado_operativo: vehiculo.estado_operativo,
          habilitado: Boolean(vehiculo.habilitado),
        }
      : null;
  }

  function presentarTurno(turno) {
    if (!turno) return null;
    return {
      id: turno.id,
      estado: turno.estado,
      inicio_planificado: turno.inicio_planificado,
      termino_planificado: turno.termino_planificado,
      inicio_real: turno.inicio_real ?? null,
      termino_real: turno.termino_real ?? null,
      margen_tolerancia_min: turno.margen_tolerancia_min,
      vehiculo: presentarVehiculo(turno.vehiculo),
      viajes: [...(turno.viajes ?? [])]
        .sort((a, b) => a.orden_en_turno - b.orden_en_turno)
        .map((viaje) => ({
          id: viaje.id,
          orden_en_turno: viaje.orden_en_turno,
          estado: viaje.estado,
          recorrido_id: viaje.recorrido_id,
          linea_id: viaje.recorrido?.linea?.id ?? null,
          linea_codigo: viaje.recorrido?.linea?.codigo ?? null,
          linea_nombre: viaje.recorrido?.linea?.nombre ?? null,
          sentido: viaje.recorrido?.sentido ?? null,
          inicio_planificado: viaje.inicio_planificado,
          termino_planificado: viaje.termino_planificado,
          inicio_real: viaje.inicio_real ?? null,
          termino_real: viaje.termino_real ?? null,
        })),
    };
  }

  function cambiosDeAsignacion(cambio) {
    if (!cambio) return null;
    let cambios;
    try {
      cambios = JSON.parse(cambio.cambios);
    } catch {
      cambios = [];
    }
    return {
      id: cambio.id,
      accion: cambio.accion,
      fecha: cambio.fecha,
      cambios,
    };
  }

  function presentar(notificacion) {
    const turno = notificacion.turno;
    const cambioVehiculo = notificacion.cambioVehiculo;
    const cambioTurno = notificacion.cambioTurno;
    const incidencia = notificacion.incidencia;
    const viaje = notificacion.viaje;

    let relacionado = null;
    if (incidencia) relacionado = { tipo: 'incidencia', id: incidencia.id };
    else if (cambioTurno) relacionado = { tipo: 'turno', id: cambioTurno.turno_id };
    else if (cambioVehiculo) relacionado = { tipo: 'vehiculo', id: cambioVehiculo.vehiculo_id };
    else if (viaje) relacionado = { tipo: 'viaje', id: viaje.id };
    else if (turno) relacionado = { tipo: 'turno', id: turno.id };
    else if (notificacion.vehiculo_id) {
      relacionado = { tipo: 'vehiculo', id: notificacion.vehiculo_id };
    }

    return {
      id: notificacion.id,
      tipo: notificacion.tipo,
      mensaje: notificacion.mensaje,
      creada_en: notificacion.creada_en,
      leida: Boolean(notificacion.leida),
      turno_id: notificacion.turno_id ?? null,
      vehiculo_id: notificacion.vehiculo_id ?? null,
      viaje_id: notificacion.viaje_id ?? null,
      incidencia_id: notificacion.incidencia_id ?? null,
      historial_estado_vehiculo_id: notificacion.historial_estado_vehiculo_id ?? null,
      cambio_turno_id: notificacion.cambio_turno_id ?? null,
      turno: presentarTurno(turno),
      vehiculo: presentarVehiculo(notificacion.vehiculo ?? turno?.vehiculo),
      incidencia: incidencia
        ? {
            id: incidencia.id,
            tipo: incidencia.tipo,
            descripcion: incidencia.descripcion,
            fecha: incidencia.fecha,
            turno_id: incidencia.turno_id ?? null,
            vehiculo_id: incidencia.vehiculo_id,
          }
        : null,
      cambio_estado_vehiculo: cambioVehiculo
        ? {
            id: cambioVehiculo.id,
            estado_anterior: cambioVehiculo.estado_anterior,
            estado_nuevo: cambioVehiculo.estado_nuevo,
            motivo: cambioVehiculo.motivo ?? null,
            fecha: cambioVehiculo.fecha,
            responsable: cambioVehiculo.responsable
              ? {
                  id: cambioVehiculo.responsable.id,
                  nombre: cambioVehiculo.responsable.nombre_visible,
                }
              : null,
          }
        : null,
      cambio_asignacion: cambiosDeAsignacion(cambioTurno),
      viaje: viaje
        ? {
            id: viaje.id,
            estado: viaje.estado,
            recorrido_id: viaje.recorrido_id,
            inicio_planificado: viaje.inicio_planificado,
            termino_planificado: viaje.termino_planificado,
            inicio_real: viaje.inicio_real ?? null,
            termino_real: viaje.termino_real ?? null,
          }
        : null,
      relacionado,
    };
  }

  const tiposDelConductor = { [Op.in]: TIPOS_LISTA };

  return {
    /** Bandeja del conductor, con los hechos nuevos ya incorporados. */
    async listar(sesion, { leida, tipo } = {}) {
      return sequelize.transaction(async (transaction) => {
        const usuario = await exigirConductor(sesion, transaction);
        await generar(usuario, transaction);

        const where = { usuario_id: usuario.id, tipo: tipo ?? tiposDelConductor };
        if (leida !== undefined) where.leida = leida ? 1 : 0;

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
          where: { usuario_id: usuario.id, tipo: tiposDelConductor, leida: 0 },
          transaction,
        });
        return {
          notificaciones: notificaciones.map(presentar),
          total: notificaciones.length,
          no_leidas: noLeidas,
        };
      });
    },

    /** Un aviso propio, con el turno, vehículo o incidencia relacionados. */
    async obtener(sesion, id) {
      return sequelize.transaction(async (transaction) => {
        const usuario = await exigirConductor(sesion, transaction);
        await generar(usuario, transaction);
        const notificacion = await Notificacion.findOne({
          where: { id, usuario_id: usuario.id, tipo: tiposDelConductor },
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
        const usuario = await exigirConductor(sesion, transaction);
        const notificacion = await Notificacion.findOne({
          where: { id, usuario_id: usuario.id, tipo: tiposDelConductor },
          transaction,
        });
        if (!notificacion) throw notFound('El aviso no existe');
        await notificacion.update({ leida: leida ? 1 : 0 }, { transaction });
        await notificacion.reload({ include: incluirRelacionados(), transaction });
        return presentar(notificacion);
      });
    },

    /** Marca como leídos todos los avisos del conductor. */
    async marcarTodasLeidas(sesion) {
      return sequelize.transaction(async (transaction) => {
        const usuario = await exigirConductor(sesion, transaction);
        await generar(usuario, transaction);
        const [actualizadas] = await Notificacion.update(
          { leida: 1 },
          {
            where: { usuario_id: usuario.id, tipo: tiposDelConductor, leida: 0 },
            transaction,
          },
        );
        return { actualizadas };
      });
    },
  };
}

module.exports = { createNotificacionesConductorService };
