// NTF-03: bandeja de avisos para el administrador.
//
// Igual que NTF-01 y NTF-02, los avisos se calculan con el estado real de la operación cada vez
// que se consulta la bandeja y quedan guardados en `notificaciones`. Cada situación tiene una
// `clave_evento`; el índice único (usuario_id, clave_evento) evita duplicados. Generar un aviso
// o marcarlo como leído no modifica la incidencia, el vehículo ni el turno.
const { Op } = require('sequelize');
const { HttpError, notFound } = require('../../utils/httpErrors');
const { guardarAviso } = require('../notificaciones/guardar-aviso');
const {
  TIPOS,
  TIPOS_LISTA,
  VENTANA_TURNOS_HORAS,
  VENTANA_AVISOS_DIAS,
  UMBRAL_SIN_UBICACION_S,
} = require('./notificaciones-admin.constantes');

const MS_POR_HORA = 60 * 60 * 1000;

/**
 * @param {ReturnType<import('../../database/models').initModels>} models
 * @param {{ ahora?: () => Date }} [opciones] `ahora` permite controlar el reloj en las pruebas
 */
function createNotificacionesAdminService(models, { ahora = () => new Date() } = {}) {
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
    Notificacion,
  } = models;

  const ahoraMs = () => ahora().getTime();
  const ahoraISO = () => ahora().toISOString();
  const haceHoras = (horas) => new Date(ahoraMs() - horas * MS_POR_HORA).toISOString();
  const horaDe = (iso) => (typeof iso === 'string' ? iso.slice(11, 16) : '');
  const minutos = (ms) => Math.max(1, Math.floor(ms / 60000));
  const plural = (n) => (n === 1 ? '' : 's');

  /** Comprueba que quien consulta es un administrador habilitado. */
  async function exigirAdministrador(sesion, transaction) {
    if (!sesion?.usuarioId) {
      throw new HttpError(401, 'Falta la sesión para consultar tus avisos', {
        code: 'NO_AUTENTICADO',
      });
    }
    const usuario = await Usuario.findByPk(sesion.usuarioId, { transaction });
    if (!usuario || usuario.rol !== 'administrador') {
      throw new HttpError(403, 'Esta acción es solo para administradores');
    }
    if (usuario.estado !== 'habilitado') {
      throw new HttpError(403, 'Tu cuenta de administrador no está habilitada');
    }
    return usuario;
  }

  /**
   * Turnos que siguen `programado` cuando ya pasó su inicio más el margen de tolerancia.
   * La referencia del aviso incluye el inicio planificado: si el turno se reprograma, una nueva
   * demora es una situación distinta.
   */
  async function avisosDeTurnosNoIniciados(usuario, transaction) {
    const turnos = await Turno.findAll({
      where: {
        estado: 'programado',
        inicio_planificado: {
          [Op.gte]: haceHoras(VENTANA_TURNOS_HORAS),
          [Op.lte]: ahoraISO(),
        },
      },
      include: [
        { model: Usuario, as: 'conductor' },
        { model: Vehiculo, as: 'vehiculo' },
      ],
      order: [['inicio_planificado', 'ASC']],
      transaction,
    });

    for (const turno of turnos) {
      const inicio = Date.parse(turno.inicio_planificado);
      if (!Number.isFinite(inicio)) continue;
      const limite = inicio + turno.margen_tolerancia_min * 60000;
      if (ahoraMs() <= limite) continue;

      const conductor = turno.conductor?.nombre_visible
        ? ` de ${turno.conductor.nombre_visible}`
        : '';
      const vehiculo = turno.vehiculo?.identificador
        ? ` Vehículo asignado: ${turno.vehiculo.identificador}.`
        : '';
      await guardarAviso(
        Notificacion,
        {
          usuario_id: usuario.id,
          tipo: TIPOS.TURNO_NO_INICIADO,
          mensaje:
            `El turno${conductor} programado a las ${horaDe(turno.inicio_planificado)} ` +
            `no se inició dentro del horario y la tolerancia de ` +
            `${turno.margen_tolerancia_min} minuto${plural(turno.margen_tolerancia_min)}.` +
            vehiculo,
          creada_en: ahoraISO(),
          clave_evento: `turno:${turno.id}:no_iniciado:${turno.inicio_planificado}`,
          turno_id: turno.id,
          vehiculo_id: turno.vehiculo_id,
        },
        transaction,
      );
    }
  }

  /** Nuevas incidencias informadas por los conductores, de cualquier tipo. */
  async function avisosDeIncidencias(usuario, transaction) {
    const incidencias = await Incidencia.findAll({
      where: { fecha: { [Op.gte]: haceHoras(VENTANA_AVISOS_DIAS * 24) } },
      include: [
        { model: Usuario, as: 'conductor' },
        { model: Vehiculo, as: 'vehiculo' },
      ],
      order: [
        ['fecha', 'DESC'],
        ['id', 'DESC'],
      ],
      limit: 200,
      transaction,
    });

    for (const incidencia of incidencias) {
      const conductor =
        incidencia.conductor?.nombre_visible ?? `conductor #${incidencia.conductor_id}`;
      const vehiculo = incidencia.vehiculo
        ? ` Vehículo: ${incidencia.vehiculo.identificador} (${incidencia.vehiculo.patente}).`
        : '';
      const clase = incidencia.tipo === 'vehiculo' ? 'del vehículo' : 'del recorrido';

      await guardarAviso(
        Notificacion,
        {
          usuario_id: usuario.id,
          tipo: TIPOS.INCIDENCIA_REPORTADA,
          mensaje: `Nueva incidencia ${clase} informada por ${conductor}: ${incidencia.descripcion}.${vehiculo}`,
          creada_en: incidencia.fecha,
          clave_evento: `incidencia:${incidencia.id}:admin`,
          incidencia_id: incidencia.id,
          turno_id: incidencia.turno_id ?? null,
          vehiculo_id: incidencia.vehiculo_id,
        },
        transaction,
      );
    }
  }

  /** Cada reporte de un vehículo fuera de servicio es una situación distinta. */
  async function avisosDeVehiculosFueraDeServicio(usuario, transaction) {
    const cambios = await HistorialEstadoVehiculo.findAll({
      where: {
        estado_nuevo: 'fuera_de_servicio',
        fecha: { [Op.gte]: haceHoras(VENTANA_AVISOS_DIAS * 24) },
      },
      include: [
        { model: Vehiculo, as: 'vehiculo' },
        { model: Usuario, as: 'responsable' },
      ],
      order: [
        ['fecha', 'DESC'],
        ['id', 'DESC'],
      ],
      limit: 200,
      transaction,
    });

    for (const cambio of cambios) {
      const vehiculo = cambio.vehiculo
        ? `${cambio.vehiculo.identificador} (${cambio.vehiculo.patente})`
        : `#${cambio.vehiculo_id}`;
      const motivo = cambio.motivo ? ` Motivo: ${cambio.motivo}.` : '';
      const responsable = cambio.responsable
        ? ` Reportado por ${cambio.responsable.nombre_visible}.`
        : '';

      await guardarAviso(
        Notificacion,
        {
          usuario_id: usuario.id,
          tipo: TIPOS.VEHICULO_FUERA_DE_SERVICIO,
          mensaje: `El vehículo ${vehiculo} fue reportado fuera de servicio.${motivo}${responsable}`,
          creada_en: cambio.fecha,
          clave_evento: `historial_vehiculo:${cambio.id}:fuera_de_servicio`,
          vehiculo_id: cambio.vehiculo_id,
          historial_estado_vehiculo_id: cambio.id,
        },
        transaction,
      );
    }
  }

  /**
   * Viajes en curso que dejaron de actualizar su ubicación. La referencia es la última posición
   * (o el inicio del viaje): mientras no llegue una nueva, el mismo episodio no vuelve a avisar.
   * El aviso describe un problema de actualización y no atribuye incumplimiento al conductor.
   */
  async function avisosDeViajesSinUbicacion(usuario, transaction) {
    const viajes = await Viaje.findAll({
      where: { estado: 'en_curso' },
      include: [
        {
          model: Turno,
          as: 'turno',
          include: [
            { model: Usuario, as: 'conductor' },
            { model: Vehiculo, as: 'vehiculo' },
          ],
        },
      ],
      order: [['id', 'ASC']],
      transaction,
    });

    for (const viaje of viajes) {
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
      const sinReporte = ahoraMs() - desde;
      if (sinReporte < UMBRAL_SIN_UBICACION_S * 1000) continue;

      const minutosSinReporte = minutos(sinReporte);
      const vehiculo = viaje.turno?.vehiculo
        ? ` del vehículo ${viaje.turno.vehiculo.identificador} (${viaje.turno.vehiculo.patente})`
        : '';
      const conductor = viaje.turno?.conductor?.nombre_visible
        ? ` Conductor: ${viaje.turno.conductor.nombre_visible}.`
        : '';

      await guardarAviso(
        Notificacion,
        {
          usuario_id: usuario.id,
          tipo: TIPOS.VIAJE_SIN_UBICACION,
          mensaje:
            `La ubicación${vehiculo} dejó de actualizarse hace ${minutosSinReporte} ` +
            `minuto${plural(minutosSinReporte)}. Es un problema de actualización de la señal; ` +
            `no implica incumplimiento del conductor.${conductor}`,
          creada_en: ahoraISO(),
          clave_evento: `viaje:${viaje.id}:sin_ubicacion:${referencia}`,
          viaje_id: viaje.id,
          turno_id: viaje.turno_id,
          vehiculo_id: viaje.turno?.vehiculo_id ?? null,
        },
        transaction,
      );
    }
  }

  /** Calcula y guarda los avisos nuevos del administrador. */
  async function generar(usuario, transaction) {
    await avisosDeTurnosNoIniciados(usuario, transaction);
    await avisosDeIncidencias(usuario, transaction);
    await avisosDeVehiculosFueraDeServicio(usuario, transaction);
    await avisosDeViajesSinUbicacion(usuario, transaction);
  }

  function incluirRelacionados() {
    return [
      {
        model: Turno,
        as: 'turno',
        include: [
          { model: Usuario, as: 'conductor' },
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
            include: [
              { model: Usuario, as: 'conductor' },
              { model: Vehiculo, as: 'vehiculo' },
            ],
          },
        ],
      },
      {
        model: Incidencia,
        as: 'incidencia',
        include: [
          { model: Usuario, as: 'conductor' },
          { model: Vehiculo, as: 'vehiculo' },
        ],
      },
      {
        model: HistorialEstadoVehiculo,
        as: 'cambioVehiculo',
        include: [
          { model: Vehiculo, as: 'vehiculo' },
          { model: Usuario, as: 'responsable' },
        ],
      },
    ];
  }

  function presentarVehiculo(vehiculo) {
    return vehiculo
      ? {
          id: vehiculo.id,
          identificador: vehiculo.identificador,
          patente: vehiculo.patente,
          capacidad: vehiculo.capacidad,
          estado_operativo: vehiculo.estado_operativo,
          habilitado: Boolean(vehiculo.habilitado),
        }
      : null;
  }

  function presentarPersona(usuario) {
    return usuario ? { id: usuario.id, nombre: usuario.nombre_visible } : null;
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
      conductor: presentarPersona(turno.conductor),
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

  function presentarViaje(viaje) {
    if (!viaje) return null;
    return {
      id: viaje.id,
      estado: viaje.estado,
      turno_id: viaje.turno_id,
      recorrido_id: viaje.recorrido_id,
      linea: viaje.recorrido?.linea
        ? {
            id: viaje.recorrido.linea.id,
            codigo: viaje.recorrido.linea.codigo,
            nombre: viaje.recorrido.linea.nombre,
            color: viaje.recorrido.linea.color,
            color_texto: viaje.recorrido.linea.color_texto ?? null,
          }
        : null,
      recorrido: viaje.recorrido
        ? { id: viaje.recorrido.id, sentido: viaje.recorrido.sentido }
        : null,
      inicio_planificado: viaje.inicio_planificado,
      termino_planificado: viaje.termino_planificado,
      inicio_real: viaje.inicio_real ?? null,
      termino_real: viaje.termino_real ?? null,
      conductor: presentarPersona(viaje.turno?.conductor),
      vehiculo: presentarVehiculo(viaje.turno?.vehiculo),
    };
  }

  function presentarIncidencia(incidencia) {
    if (!incidencia) return null;
    return {
      id: incidencia.id,
      tipo: incidencia.tipo,
      descripcion: incidencia.descripcion,
      fecha: incidencia.fecha,
      turno_id: incidencia.turno_id ?? null,
      vehiculo_id: incidencia.vehiculo_id,
      conductor: presentarPersona(incidencia.conductor),
      vehiculo: presentarVehiculo(incidencia.vehiculo),
    };
  }

  function presentarCambioVehiculo(cambio) {
    if (!cambio) return null;
    return {
      id: cambio.id,
      estado_anterior: cambio.estado_anterior,
      estado_nuevo: cambio.estado_nuevo,
      motivo: cambio.motivo ?? null,
      fecha: cambio.fecha,
      vehiculo: presentarVehiculo(cambio.vehiculo),
      responsable: presentarPersona(cambio.responsable),
    };
  }

  function presentar(notificacion) {
    const turno = notificacion.turno;
    const viaje = notificacion.viaje;
    const incidencia = notificacion.incidencia;
    const cambioVehiculo = notificacion.cambioVehiculo;

    const vehiculo =
      notificacion.vehiculo ??
      turno?.vehiculo ??
      viaje?.turno?.vehiculo ??
      incidencia?.vehiculo ??
      cambioVehiculo?.vehiculo ??
      null;
    const conductor =
      turno?.conductor ??
      viaje?.turno?.conductor ??
      incidencia?.conductor ??
      cambioVehiculo?.responsable ??
      null;

    let relacionado = null;
    if (incidencia) relacionado = { tipo: 'incidencia', id: incidencia.id };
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
      conductor: presentarPersona(conductor),
      vehiculo: presentarVehiculo(vehiculo),
      turno: presentarTurno(turno),
      viaje: presentarViaje(viaje),
      incidencia: presentarIncidencia(incidencia),
      cambio_estado_vehiculo: presentarCambioVehiculo(cambioVehiculo),
      relacionado,
    };
  }

  const tiposDelAdministrador = { [Op.in]: TIPOS_LISTA };

  return {
    /** Bandeja del administrador, con las situaciones nuevas ya incorporadas. */
    async listar(sesion, { leida, tipo } = {}) {
      return sequelize.transaction(async (transaction) => {
        const usuario = await exigirAdministrador(sesion, transaction);
        await generar(usuario, transaction);

        const where = { usuario_id: usuario.id, tipo: tipo ?? tiposDelAdministrador };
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
          where: { usuario_id: usuario.id, tipo: tiposDelAdministrador, leida: 0 },
          transaction,
        });
        return {
          notificaciones: notificaciones.map(presentar),
          total: notificaciones.length,
          no_leidas: noLeidas,
        };
      });
    },

    /** Un aviso propio, con el registro relacionado para poder revisarlo. */
    async obtener(sesion, id) {
      return sequelize.transaction(async (transaction) => {
        const usuario = await exigirAdministrador(sesion, transaction);
        await generar(usuario, transaction);
        const notificacion = await Notificacion.findOne({
          where: { id, usuario_id: usuario.id, tipo: tiposDelAdministrador },
          include: incluirRelacionados(),
          transaction,
        });
        if (!notificacion) throw notFound('El aviso no existe');
        return presentar(notificacion);
      });
    },

    /** Marca un aviso como leído o no leído. Solo cambia `leida`. */
    async actualizar(sesion, id, { leida }) {
      return sequelize.transaction(async (transaction) => {
        const usuario = await exigirAdministrador(sesion, transaction);
        const notificacion = await Notificacion.findOne({
          where: { id, usuario_id: usuario.id, tipo: tiposDelAdministrador },
          transaction,
        });
        if (!notificacion) throw notFound('El aviso no existe');
        await notificacion.update({ leida: leida ? 1 : 0 }, { transaction });
        await notificacion.reload({ include: incluirRelacionados(), transaction });
        return presentar(notificacion);
      });
    },

    /** Marca como leídos todos los avisos del administrador. */
    async marcarTodasLeidas(sesion) {
      return sequelize.transaction(async (transaction) => {
        const usuario = await exigirAdministrador(sesion, transaction);
        await generar(usuario, transaction);
        const [actualizadas] = await Notificacion.update(
          { leida: 1 },
          {
            where: { usuario_id: usuario.id, tipo: tiposDelAdministrador, leida: 0 },
            transaction,
          },
        );
        return { actualizadas };
      });
    },
  };
}

module.exports = { createNotificacionesAdminService };
