// ADM-02: el administrador registra, edita y habilita o deshabilita conductores y vehículos.
//
// Reglas:
//  - El identificador de cada conductor y la patente de cada vehículo no se repiten
//    (se comparan sin distinguir mayúsculas).
//  - El estado operativo del vehículo se cambia solo por su ruta propia; cada cambio queda en
//    historial_estado_vehiculo con fecha, responsable y motivo.
//  - Un vehículo deshabilitado o no operativo deja de ser asignable a nuevos turnos (ADM-03 ya
//    lo comprueba al crearlos).
//  - El detalle del vehículo reúne el historial de estados y las incidencias que informaron los
//    conductores, para que el administrador pueda revisarlas.
const { Op, fn, col, where: condicion } = require('sequelize');
const bcrypt = require('bcryptjs');
const { badRequest, notFound, conflict, HttpError } = require('../../utils/httpErrors');

const VEHICULO_ASIGNABLE = ['operativo', 'operativo_con_observaciones'];

const rondasBcrypt = () => Number(process.env.BCRYPT_ROUNDS) || 10;

/** Campos del conductor que pueden salir en una respuesta (nunca el hash de la contraseña). */
const ATRIBUTOS_CONDUCTOR = [
  'id',
  'nombre_visible',
  'identificador',
  'correo',
  'telefono',
  'datos_contacto',
  'estado',
  'dos_factores_activo',
  'fecha_registro',
];

/**
 * Ojo: con una sola conexión SQLite, toda consulta dentro de una transacción lleva `{ transaction }`.
 * @param {ReturnType<import('../../database/models').initModels>} models
 * @param {{ ahora?: () => Date }} [opciones] `ahora` permite controlar el reloj en las pruebas
 */
function createFlotaService(models, { ahora = () => new Date() } = {}) {
  const { sequelize, Usuario, Vehiculo, Incidencia, HistorialEstadoVehiculo, Turno } = models;
  const ahoraISO = () => ahora().toISOString();

  const presentarConductor = (c) => ({
    id: c.id,
    nombre: c.nombre_visible,
    identificador: c.identificador ?? null,
    correo: c.correo ?? null,
    telefono: c.telefono ?? null,
    datos_contacto: c.datos_contacto ?? null,
    estado: c.estado,
    habilitado: c.estado === 'habilitado',
    dos_factores_activo: Boolean(c.dos_factores_activo),
    fecha_registro: c.fecha_registro ?? null,
  });

  const presentarVehiculo = (v, extra = {}) => ({
    id: v.id,
    identificador: v.identificador,
    patente: v.patente,
    capacidad: v.capacidad,
    estado_operativo: v.estado_operativo,
    habilitado: Boolean(v.habilitado),
    asignable: Boolean(v.habilitado) && VEHICULO_ASIGNABLE.includes(v.estado_operativo),
    ...extra,
  });

  const presentarHistorial = (h) => {
    const { responsable, ...datos } = h.get({ plain: true });
    return { ...datos, responsable_nombre: responsable?.nombre_visible ?? null };
  };

  const presentarIncidencia = (i, vehiculoIdentificador) => {
    const { conductor, ...datos } = i.get({ plain: true });
    return {
      ...datos,
      conductor_nombre: conductor?.nombre_visible ?? null,
      vehiculo_identificador: vehiculoIdentificador,
    };
  };

  async function conductorConId(id, transaction) {
    const conductor = await Usuario.findOne({
      where: { id, rol: 'conductor' },
      attributes: ATRIBUTOS_CONDUCTOR,
      transaction,
    });
    if (!conductor) throw notFound('El conductor no existe');
    return conductor;
  }

  async function vehiculoConId(id, transaction) {
    const vehiculo = await Vehiculo.findByPk(id, { transaction });
    if (!vehiculo) throw notFound('El vehículo no existe');
    return vehiculo;
  }

  /** ¿Otro conductor ya usa este identificador? (sin distinguir mayúsculas). */
  async function identificadorConductorOcupado(identificador, excepto, transaction) {
    const otro = await Usuario.findOne({
      where: {
        [Op.and]: [
          condicion(fn('upper', col('identificador')), identificador.toUpperCase()),
          ...(excepto ? [{ id: { [Op.ne]: excepto } }] : []),
        ],
      },
      transaction,
    });
    return Boolean(otro);
  }

  /** ¿Otra cuenta ya usa este correo o teléfono? Devuelve el detalle de los campos en conflicto. */
  async function exigirContactoLibre(correo, telefono, excepto, transaction) {
    const condiciones = [];
    if (correo) condiciones.push({ correo });
    if (telefono) condiciones.push({ telefono });
    if (condiciones.length === 0) return;

    const existente = await Usuario.findOne({
      where: {
        [Op.or]: condiciones,
        ...(excepto ? { id: { [Op.ne]: excepto } } : {}),
      },
      transaction,
    });
    if (!existente) return;

    const detalles = [];
    if (correo && existente.correo === correo) {
      detalles.push({
        campo: 'body.correo',
        mensaje: 'Ya existe una cuenta con este correo electrónico',
      });
    }
    if (telefono && existente.telefono === telefono) {
      detalles.push({ campo: 'body.telefono', mensaje: 'Ya existe una cuenta con este teléfono' });
    }
    throw new HttpError(409, 'Ya existe una cuenta con el correo o teléfono indicado', {
      code: 'CUENTA_DUPLICADA',
      details: detalles,
    });
  }

  /** ¿Otro vehículo ya usa este identificador o patente? (sin distinguir mayúsculas). */
  async function vehiculoDuplicado(campo, valor, excepto, transaction) {
    const otro = await Vehiculo.findOne({
      where: {
        [Op.and]: [
          condicion(fn('upper', col(campo)), valor.toUpperCase()),
          ...(excepto ? [{ id: { [Op.ne]: excepto } }] : []),
        ],
      },
      transaction,
    });
    return Boolean(otro);
  }

  async function vehiculoCompleto(id, transaction) {
    const vehiculo = await vehiculoConId(id, transaction);
    const historial = await HistorialEstadoVehiculo.findAll({
      where: { vehiculo_id: id },
      include: [{ model: Usuario, as: 'responsable', attributes: ['id', 'nombre_visible'] }],
      order: [
        ['fecha', 'DESC'],
        ['id', 'DESC'],
      ],
      transaction,
    });
    const incidencias = await Incidencia.findAll({
      where: { vehiculo_id: id },
      include: [{ model: Usuario, as: 'conductor', attributes: ['id', 'nombre_visible'] }],
      order: [
        ['fecha', 'DESC'],
        ['id', 'DESC'],
      ],
      transaction,
    });
    return {
      ...presentarVehiculo(vehiculo, { total_incidencias: incidencias.length }),
      historial_estados: historial.map(presentarHistorial),
      incidencias: incidencias.map((i) => presentarIncidencia(i, vehiculo.identificador)),
    };
  }

  return {
    // ── Conductores ──

    /** Todos los conductores, también los deshabilitados, con búsqueda por nombre o identificador. */
    async listarConductores({ q, estado } = {}) {
      const where = { rol: 'conductor' };
      if (estado) where.estado = estado;
      if (q) {
        where[Op.or] = [
          { nombre_visible: { [Op.like]: `%${q}%` } },
          { identificador: { [Op.like]: `%${q}%` } },
          { correo: { [Op.like]: `%${q}%` } },
        ];
      }
      const conductores = await Usuario.findAll({
        where,
        attributes: ATRIBUTOS_CONDUCTOR,
        order: [['nombre_visible', 'ASC']],
      });
      return conductores.map(presentarConductor);
    },

    async obtenerConductor(id) {
      return presentarConductor(await conductorConId(id));
    },

    async crearConductor(datos) {
      const identificador = datos.identificador.toUpperCase();
      const passwordHash = await bcrypt.hash(datos.password, rondasBcrypt());

      return sequelize.transaction(async (transaction) => {
        if (await identificadorConductorOcupado(identificador, null, transaction)) {
          throw conflict(`Ya existe un conductor con el identificador ${identificador}`);
        }
        await exigirContactoLibre(datos.correo, datos.telefono, null, transaction);

        let conductor;
        try {
          conductor = await Usuario.create(
            {
              rol: 'conductor',
              nombre_visible: datos.nombre,
              identificador,
              correo: datos.correo ?? null,
              telefono: datos.telefono ?? null,
              datos_contacto: datos.datos_contacto ?? null,
              password_hash: passwordHash,
              estado: datos.estado ?? 'habilitado',
              tipo_acceso: 'registrado',
              correo_verificado: datos.correo ? 1 : 0,
              telefono_verificado: datos.telefono ? 1 : 0,
              terminos_aceptados_en: ahoraISO(),
              fecha_registro: ahoraISO(),
            },
            { transaction },
          );
        } catch (err) {
          // Carrera entre dos registros simultáneos: la base también tiene UNIQUE.
          if (err.name === 'SequelizeUniqueConstraintError') {
            throw conflict('Ya existe una cuenta o un conductor con esos datos');
          }
          throw err;
        }
        return presentarConductor(conductor);
      });
    },

    async editarConductor(id, datos) {
      return sequelize.transaction(async (transaction) => {
        const conductor = await conductorConId(id, transaction);

        if (
          datos.identificador &&
          (await identificadorConductorOcupado(datos.identificador, id, transaction))
        ) {
          throw conflict(`Ya existe un conductor con el identificador ${datos.identificador}`);
        }
        if (datos.correo !== undefined || datos.telefono !== undefined) {
          const correoFinal = datos.correo !== undefined ? datos.correo : conductor.correo;
          const telefonoFinal = datos.telefono !== undefined ? datos.telefono : conductor.telefono;
          if (!correoFinal && !telefonoFinal) {
            throw badRequest('El conductor debe tener al menos un correo o un teléfono');
          }
          await exigirContactoLibre(datos.correo, datos.telefono, id, transaction);
        }

        const cambios = {};
        if (datos.nombre !== undefined) cambios.nombre_visible = datos.nombre;
        for (const campo of ['identificador', 'correo', 'telefono', 'datos_contacto']) {
          if (datos[campo] !== undefined) cambios[campo] = datos[campo];
        }
        if (Object.keys(cambios).length === 0) throw badRequest('No hay cambios que guardar');
        await conductor.update(cambios, { transaction });
        return presentarConductor(conductor);
      });
    },

    /** Habilitar o deshabilitar la cuenta. Deshabilitada pierde el acceso de inmediato (ACC-03). */
    async habilitarConductor(id, habilitado) {
      return sequelize.transaction(async (transaction) => {
        const conductor = await conductorConId(id, transaction);
        // Deshabilitado pierde el acceso: no podría cerrar su turno ni su viaje, que quedarían
        // abiertos para siempre (y bloquearían cambios en la red). Se espera a que termine.
        if (!habilitado) {
          const enCurso = await Turno.count({
            where: { conductor_id: id, estado: 'en_curso' },
            transaction,
          });
          if (enCurso > 0) {
            throw conflict(
              'El conductor tiene un turno en curso: podrás deshabilitarlo cuando lo termine.',
              { code: 'TURNO_EN_CURSO' },
            );
          }
        }
        const estado = habilitado ? 'habilitado' : 'deshabilitado';
        if (conductor.estado !== estado) await conductor.update({ estado }, { transaction });
        return presentarConductor(conductor);
      });
    },

    // ── Vehículos ──

    /** Todos los vehículos, con la cantidad de incidencias informadas por los conductores. */
    async listarVehiculos({ q, estado_operativo: estadoOperativo, habilitado } = {}) {
      const where = {};
      if (estadoOperativo) where.estado_operativo = estadoOperativo;
      if (habilitado !== undefined) where.habilitado = habilitado ? 1 : 0;
      if (q) {
        where[Op.or] = [
          { identificador: { [Op.like]: `%${q}%` } },
          { patente: { [Op.like]: `%${q}%` } },
        ];
      }
      const vehiculos = await Vehiculo.findAll({
        where,
        order: [['identificador', 'ASC']],
      });

      const conteos = await Incidencia.findAll({
        attributes: ['vehiculo_id', [fn('count', col('id')), 'total']],
        group: ['vehiculo_id'],
        raw: true,
      });
      const totalDe = new Map(conteos.map((c) => [c.vehiculo_id, Number(c.total)]));
      return vehiculos.map((v) =>
        presentarVehiculo(v, { total_incidencias: totalDe.get(v.id) ?? 0 }),
      );
    },

    async obtenerVehiculo(id) {
      return sequelize.transaction((transaction) => vehiculoCompleto(id, transaction));
    },

    async crearVehiculo(datos) {
      const identificador = datos.identificador.toUpperCase();
      const patente = datos.patente.toUpperCase();

      return sequelize.transaction(async (transaction) => {
        if (await vehiculoDuplicado('identificador', identificador, null, transaction)) {
          throw conflict(`Ya existe un vehículo con el identificador ${identificador}`);
        }
        if (await vehiculoDuplicado('patente', patente, null, transaction)) {
          throw conflict(`Ya existe un vehículo con la patente ${patente}`);
        }

        let vehiculo;
        try {
          vehiculo = await Vehiculo.create(
            {
              identificador,
              patente,
              capacidad: datos.capacidad,
              estado_operativo: datos.estado_operativo ?? 'operativo',
              habilitado: datos.habilitado === false ? 0 : 1,
            },
            { transaction },
          );
        } catch (err) {
          if (err.name === 'SequelizeUniqueConstraintError') {
            throw conflict('Ya existe un vehículo con ese identificador o patente');
          }
          throw err;
        }
        return vehiculoCompleto(vehiculo.id, transaction);
      });
    },

    async editarVehiculo(id, datos) {
      return sequelize.transaction(async (transaction) => {
        const vehiculo = await vehiculoConId(id, transaction);

        if (
          datos.identificador &&
          (await vehiculoDuplicado('identificador', datos.identificador, id, transaction))
        ) {
          throw conflict(`Ya existe un vehículo con el identificador ${datos.identificador}`);
        }
        if (datos.patente && (await vehiculoDuplicado('patente', datos.patente, id, transaction))) {
          throw conflict(`Ya existe un vehículo con la patente ${datos.patente}`);
        }

        const cambios = Object.fromEntries(
          Object.entries(datos).filter(([, valor]) => valor !== undefined),
        );
        if (Object.keys(cambios).length === 0) throw badRequest('No hay cambios que guardar');
        await vehiculo.update(cambios, { transaction });
        return vehiculoCompleto(id, transaction);
      });
    },

    /**
     * Cambia el estado operativo y deja el cambio en el historial. El motivo es obligatorio
     * para que el registro explique por qué el vehículo quedó así.
     */
    async cambiarEstadoVehiculo(responsableId, id, { estado_operativo: estadoNuevo, motivo }) {
      return sequelize.transaction(async (transaction) => {
        const vehiculo = await vehiculoConId(id, transaction);
        const estadoAnterior = vehiculo.estado_operativo;
        if (estadoAnterior === estadoNuevo) {
          throw conflict(`El vehículo ya está en estado ${estadoNuevo}`);
        }

        await HistorialEstadoVehiculo.create(
          {
            vehiculo_id: id,
            responsable_id: responsableId,
            estado_anterior: estadoAnterior,
            estado_nuevo: estadoNuevo,
            motivo,
            fecha: ahoraISO(),
          },
          { transaction },
        );
        await vehiculo.update({ estado_operativo: estadoNuevo }, { transaction });
        return vehiculoCompleto(id, transaction);
      });
    },

    /** Habilitar o deshabilitar el vehículo para nuevas asignaciones (no borra su historial). */
    async habilitarVehiculo(id, habilitado) {
      return sequelize.transaction(async (transaction) => {
        const vehiculo = await vehiculoConId(id, transaction);
        const valor = habilitado ? 1 : 0;
        if (vehiculo.habilitado !== valor) {
          await vehiculo.update({ habilitado: valor }, { transaction });
        }
        return vehiculoCompleto(id, transaction);
      });
    },
  };
}

module.exports = { createFlotaService };
