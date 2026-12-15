// ACC-05: perfil del pasajero registrado. Permite cambiar nombre, alias, foto y correo;
// el correo nuevo se verifica antes de reemplazar al anterior.
const bcrypt = require('bcryptjs');
const { Op, UniqueConstraintError } = require('sequelize');

const { HttpError, badRequest, conflict } = require('../../utils/httpErrors');
const { generarCodigo } = require('../../utils/codigos');

const CODIGO_MINUTOS_POR_DEFECTO = 15;
const REENVIO_ESPERA_SEGUNDOS_POR_DEFECTO = 60;
const LOGIN_MAX_INTENTOS_POR_DEFECTO = 5;
const LOGIN_VENTANA_MINUTOS_POR_DEFECTO = 15;
const LOGIN_BLOQUEO_MINUTOS_POR_DEFECTO = 5;

/** Número positivo desde el entorno, o el valor por defecto. */
function numeroPositivo(valor, defecto) {
  const numero = Number(valor);
  return Number.isFinite(numero) && numero > 0 ? numero : defecto;
}

const rondasBcrypt = () => Number(process.env.BCRYPT_ROUNDS) || 10;
const minutosCodigo = () =>
  Number(process.env.CODIGO_VERIFICACION_MINUTOS) || CODIGO_MINUTOS_POR_DEFECTO;

/** Datos del perfil que puede ver la persona dueña de la cuenta. */
function perfilPublico(usuario) {
  return {
    id: usuario.id,
    nombre: usuario.nombre_visible,
    alias: usuario.alias ?? null,
    correo: usuario.correo ?? null,
    telefono: usuario.telefono ?? null,
    foto: usuario.foto ?? null,
    rol: usuario.rol,
    estado: usuario.estado,
    tipo_acceso: usuario.tipo_acceso,
    correo_verificado: Boolean(usuario.correo_verificado),
    telefono_verificado: Boolean(usuario.telefono_verificado),
    dos_factores_activo: Boolean(usuario.dos_factores_activo),
    fecha_registro: usuario.fecha_registro,
    correo_pendiente: usuario.correo_pendiente
      ? {
          correo: usuario.correo_pendiente,
          expira_en: usuario.codigo_correo_pendiente_expira ?? null,
        }
      : null,
  };
}

/**
 * @param {ReturnType<import('../../database/models').initModels>} models
 * @param {{ ahora?: () => Date }} [opciones] `ahora` permite controlar el reloj en las pruebas
 */
function createPerfilService({ sequelize, Usuario }, { ahora = () => new Date() } = {}) {
  // Mismo criterio que ACC-02: los códigos de 6 dígitos no se pueden adivinar probando.
  const maxIntentos = Math.floor(
    numeroPositivo(process.env.LOGIN_MAX_INTENTOS, LOGIN_MAX_INTENTOS_POR_DEFECTO),
  );
  const ventanaMs =
    numeroPositivo(process.env.LOGIN_VENTANA_MINUTOS, LOGIN_VENTANA_MINUTOS_POR_DEFECTO) * 60_000;
  const bloqueoMs =
    numeroPositivo(process.env.LOGIN_BLOQUEO_MINUTOS, LOGIN_BLOQUEO_MINUTOS_POR_DEFECTO) * 60_000;
  const intentos = new Map();

  const esperaReenvioMs =
    numeroPositivo(process.env.REENVIO_ESPERA_SEGUNDOS, REENVIO_ESPERA_SEGUNDOS_POR_DEFECTO) * 1000;
  const ultimosEnvios = new Map();

  function limpiarIntentosVencidos(ahoraMs) {
    for (const [clave, registro] of intentos) {
      if (registro.bloqueadoHasta <= ahoraMs && ahoraMs - registro.desde >= ventanaMs) {
        intentos.delete(clave);
      }
    }
  }

  function exigirSinBloqueo(clave) {
    const ahoraMs = ahora().getTime();
    limpiarIntentosVencidos(ahoraMs);
    const registro = intentos.get(clave);
    if (!registro || registro.bloqueadoHasta <= ahoraMs) return;

    const segundos = Math.max(1, Math.ceil((registro.bloqueadoHasta - ahoraMs) / 1000));
    const error = new HttpError(
      429,
      `Demasiados intentos fallidos. Espera ${segundos} segundos e inténtalo de nuevo`,
      {
        code: 'DEMASIADOS_INTENTOS',
        details: [{ campo: 'espera_segundos', mensaje: String(segundos) }],
      },
    );
    error.retryAfterSegundos = segundos;
    throw error;
  }

  function registrarIntentoFallido(clave) {
    const ahoraMs = ahora().getTime();
    const actual = intentos.get(clave);
    const registro =
      actual && actual.bloqueadoHasta <= ahoraMs && ahoraMs - actual.desde < ventanaMs
        ? actual
        : { fallos: 0, desde: ahoraMs, bloqueadoHasta: 0 };

    registro.fallos += 1;
    if (registro.fallos >= maxIntentos) {
      registro.fallos = 0;
      registro.desde = ahoraMs;
      registro.bloqueadoHasta = ahoraMs + bloqueoMs;
    }
    intentos.set(clave, registro);
  }

  function exigirEsperaDeReenvio(clave) {
    const ahoraMs = ahora().getTime();
    for (const [otra, momento] of ultimosEnvios) {
      if (ahoraMs - momento >= esperaReenvioMs) ultimosEnvios.delete(otra);
    }
    const anterior = ultimosEnvios.get(clave);
    if (anterior !== undefined) {
      const segundos = Math.max(1, Math.ceil((anterior + esperaReenvioMs - ahoraMs) / 1000));
      const error = new HttpError(
        429,
        `Ya enviamos un código hace poco. Espera ${segundos} segundos para pedir otro`,
        {
          code: 'DEMASIADOS_INTENTOS',
          details: [{ campo: 'espera_segundos', mensaje: String(segundos) }],
        },
      );
      error.retryAfterSegundos = segundos;
      throw error;
    }
    ultimosEnvios.set(clave, ahoraMs);
  }

  /** Cuenta autenticada y registrada (los invitados no tienen perfil que conservar). */
  async function usuarioDeSesion(sesion) {
    if (!sesion?.usuarioId) {
      throw new HttpError(401, 'Falta la sesión para esta operación', {
        code: 'NO_AUTENTICADO',
      });
    }
    if (sesion.tipoAcceso === 'invitado') {
      throw new HttpError(403, 'Crea una cuenta para configurar tu perfil', {
        code: 'CUENTA_INVITADA',
      });
    }

    const usuario = await Usuario.findByPk(sesion.usuarioId);
    if (!usuario) {
      throw new HttpError(401, 'La sesión no es válida', { code: 'NO_AUTENTICADO' });
    }
    if (usuario.estado === 'deshabilitado') {
      throw new HttpError(403, 'La cuenta está deshabilitada. Contacta al administrador', {
        code: 'CUENTA_DESHABILITADA',
      });
    }
    if (usuario.tipo_acceso === 'invitado') {
      throw new HttpError(403, 'Crea una cuenta para configurar tu perfil', {
        code: 'CUENTA_INVITADA',
      });
    }
    return usuario;
  }

  /** El alias se compara sin distinguir mayúsculas; el índice de la base lo garantiza. */
  async function exigirAliasLibre(usuario, alias) {
    const ocupado = await Usuario.findOne({
      where: {
        [Op.and]: [
          sequelize.where(sequelize.fn('lower', sequelize.col('alias')), alias.toLowerCase()),
          { id: { [Op.ne]: usuario.id } },
        ],
      },
    });
    if (ocupado) {
      throw conflict('Ese alias ya está en uso. Elige otro', {
        code: 'ALIAS_EN_USO',
        details: [{ campo: 'body.alias', mensaje: 'Ese alias ya está en uso' }],
      });
    }
  }

  /** Otro tipo de cuenta no puede quedarse con el correo que este pasajero quiere usar. */
  async function exigirCorreoLibre(usuario, correo) {
    const ocupado = await Usuario.findOne({ where: { correo } });
    if (ocupado && ocupado.id !== usuario.id) {
      throw conflict('Ya existe una cuenta con este correo electrónico', {
        code: 'CUENTA_DUPLICADA',
        details: [{ campo: 'body.correo', mensaje: 'Ya existe una cuenta con este correo' }],
      });
    }
  }

  return {
    /** Perfil de la cuenta autenticada. */
    async obtener(sesion) {
      return perfilPublico(await usuarioDeSesion(sesion));
    },

    /**
     * ACC-05: cambia nombre, alias y foto en una sola operación. Si algo no cumple, no se
     * guarda nada: el frontend puede descartar el borrador y dejar el perfil como estaba.
     */
    async actualizar(sesion, cambios) {
      const usuario = await usuarioDeSesion(sesion);

      const datos = {};
      if (cambios.nombre !== undefined) datos.nombre_visible = cambios.nombre;
      if (cambios.alias !== undefined) {
        if (cambios.alias !== null) await exigirAliasLibre(usuario, cambios.alias);
        datos.alias = cambios.alias;
      }
      if (cambios.foto !== undefined) datos.foto = cambios.foto;

      try {
        await usuario.update(datos);
      } catch (error) {
        // Dos cuentas eligiendo el mismo alias a la vez: el índice único deja pasar solo una.
        if (error instanceof UniqueConstraintError) {
          throw conflict('Ese alias ya está en uso. Elige otro', { code: 'ALIAS_EN_USO' });
        }
        throw error;
      }

      return perfilPublico(usuario);
    },

    /**
     * ACC-05: pide reemplazar el correo. El cambio queda pendiente hasta confirmar el código;
     * el correo anterior sigue siendo el de la cuenta y el de inicio de sesión.
     */
    async solicitarCambioCorreo(sesion, correo) {
      const usuario = await usuarioDeSesion(sesion);

      if ((usuario.correo || '').toLowerCase() === correo) {
        throw conflict('El correo indicado ya es el de tu cuenta', {
          code: 'CORREO_SIN_CAMBIOS',
        });
      }
      await exigirCorreoLibre(usuario, correo);
      exigirEsperaDeReenvio(`perfil-correo:${usuario.id}`);

      const codigo = generarCodigo();
      const expira = new Date(ahora().getTime() + minutosCodigo() * 60 * 1000).toISOString();
      await usuario.update({
        correo_pendiente: correo,
        codigo_correo_pendiente: await bcrypt.hash(codigo, rondasBcrypt()),
        codigo_correo_pendiente_expira: expira,
      });

      return {
        mensaje: 'Enviamos un código de verificación al correo nuevo',
        correo_pendiente: correo,
        verificacion: { requerida: true, canal: 'correo', expira_en: expira },
        codigo,
      };
    },

    /** ACC-05: solo con el código correcto el correo nuevo reemplaza al anterior. */
    async confirmarCambioCorreo(sesion, codigo) {
      const usuario = await usuarioDeSesion(sesion);

      if (!usuario.correo_pendiente || !usuario.codigo_correo_pendiente) {
        throw conflict('No hay un cambio de correo pendiente', {
          code: 'SIN_CAMBIO_PENDIENTE',
        });
      }
      if (
        !usuario.codigo_correo_pendiente_expira ||
        new Date(usuario.codigo_correo_pendiente_expira).getTime() <= ahora().getTime()
      ) {
        throw conflict('El código de verificación expiró. Solicita uno nuevo', {
          code: 'CODIGO_EXPIRADO',
        });
      }

      const clave = `perfil-correo:${usuario.id}`;
      exigirSinBloqueo(clave);
      if (!(await bcrypt.compare(codigo, usuario.codigo_correo_pendiente))) {
        registrarIntentoFallido(clave);
        throw badRequest('El código de verificación no es correcto', { code: 'CODIGO_INVALIDO' });
      }
      intentos.delete(clave);

      // Otra cuenta pudo registrar ese correo mientras se esperaba el código.
      await exigirCorreoLibre(usuario, usuario.correo_pendiente);

      try {
        await usuario.update({
          correo: usuario.correo_pendiente,
          correo_verificado: 1,
          correo_pendiente: null,
          codigo_correo_pendiente: null,
          codigo_correo_pendiente_expira: null,
        });
      } catch (error) {
        if (error instanceof UniqueConstraintError) {
          throw conflict('Ya existe una cuenta con este correo electrónico', {
            code: 'CUENTA_DUPLICADA',
          });
        }
        throw error;
      }

      return perfilPublico(usuario);
    },

    /** Descarta el cambio pendiente: el correo actual se mantiene. */
    async cancelarCambioCorreo(sesion) {
      const usuario = await usuarioDeSesion(sesion);
      await usuario.update({
        correo_pendiente: null,
        codigo_correo_pendiente: null,
        codigo_correo_pendiente_expira: null,
      });
      return {
        mensaje: 'Cambio de correo descartado',
        correo: usuario.correo ?? null,
      };
    },
  };
}

module.exports = { createPerfilService };
