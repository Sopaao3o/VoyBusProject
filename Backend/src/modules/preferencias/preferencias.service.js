// ACC-06: preferencias personales de la cuenta (idioma, tema, notificaciones por tipo y
// privacidad). Cada cuenta tiene una sola fila; si todavía no existe, se crea con los valores
// iniciales. Los invitados no tienen preferencias que conservar.
const { UniqueConstraintError } = require('sequelize');

const { HttpError } = require('../../utils/httpErrors');
const {
  IDIOMAS,
  TEMAS,
  NOTIFICACIONES,
  PRIVACIDAD,
  VALORES_POR_DEFECTO,
} = require('./preferencias.constantes');

/** Datos públicos de las preferencias, con los booleanos ya convertidos. */
function preferenciasPublicas(registro) {
  return {
    idioma: registro.idioma,
    tema: registro.tema,
    notificaciones: Object.fromEntries(
      NOTIFICACIONES.map(({ tipo, columna }) => [tipo, Boolean(registro[columna])]),
    ),
    privacidad: Object.fromEntries(
      PRIVACIDAD.map(({ clave, columna }) => [clave, Boolean(registro[columna])]),
    ),
    actualizado_en: registro.actualizado_en ?? null,
  };
}

/**
 * @param {ReturnType<import('../../database/models').initModels>} models
 * @param {{ ahora?: () => Date }} [opciones] `ahora` permite controlar el reloj en las pruebas
 */
function createPreferenciasService({ PreferenciaUsuario }, { ahora = () => new Date() } = {}) {
  /** Cualquier cuenta registrada puede elegir sus preferencias; los invitados no. */
  function exigirCuenta(sesion) {
    if (!sesion?.usuarioId) {
      throw new HttpError(401, 'Falta la sesión para esta operación', {
        code: 'NO_AUTENTICADO',
      });
    }
    if (sesion.tipoAcceso === 'invitado') {
      throw new HttpError(403, 'Crea una cuenta para configurar tus preferencias', {
        code: 'CUENTA_INVITADA',
      });
    }
  }

  /** Fila de la cuenta; la primera vez se crea con los valores por defecto. */
  async function registroDe(usuarioId) {
    const existente = await PreferenciaUsuario.findByPk(usuarioId);
    if (existente) return existente;

    try {
      return await PreferenciaUsuario.create({ usuario_id: usuarioId });
    } catch (error) {
      // Dos peticiones simultáneas: la clave primaria deja crear una sola fila.
      if (!(error instanceof UniqueConstraintError)) throw error;
      return PreferenciaUsuario.findByPk(usuarioId);
    }
  }

  return {
    /** Preferencias actuales de la cuenta. */
    async obtener(sesion) {
      exigirCuenta(sesion);
      return preferenciasPublicas(await registroDe(sesion.usuarioId));
    },

    /**
     * Cambia solo lo que llegue en el cuerpo. Los cambios son inmediatos: la respuesta ya
     * trae los valores guardados.
     */
    async actualizar(sesion, cambios) {
      exigirCuenta(sesion);
      const registro = await registroDe(sesion.usuarioId);

      const datos = { actualizado_en: ahora().toISOString() };
      if (cambios.idioma !== undefined) datos.idioma = cambios.idioma;
      if (cambios.tema !== undefined) datos.tema = cambios.tema;

      for (const { tipo, columna } of NOTIFICACIONES) {
        const valor = cambios.notificaciones?.[tipo];
        if (valor !== undefined) datos[columna] = valor ? 1 : 0;
      }
      for (const { clave, columna } of PRIVACIDAD) {
        const valor = cambios.privacidad?.[clave];
        if (valor !== undefined) datos[columna] = valor ? 1 : 0;
      }

      await registro.update(datos);
      return preferenciasPublicas(registro);
    },

    /** Vuelve a los valores seguros iniciales en una sola operación. */
    async restablecer(sesion) {
      exigirCuenta(sesion);
      const registro = await registroDe(sesion.usuarioId);

      const datos = {
        idioma: VALORES_POR_DEFECTO.idioma,
        tema: VALORES_POR_DEFECTO.tema,
        actualizado_en: ahora().toISOString(),
      };
      for (const { tipo, columna, predeterminado } of NOTIFICACIONES) {
        datos[columna] = (VALORES_POR_DEFECTO.notificaciones[tipo] ?? predeterminado) ? 1 : 0;
      }
      for (const { clave, columna, predeterminado } of PRIVACIDAD) {
        datos[columna] = (VALORES_POR_DEFECTO.privacidad[clave] ?? predeterminado) ? 1 : 0;
      }

      await registro.update(datos);
      return preferenciasPublicas(registro);
    },

    /** Catálogo de opciones que la app soporta, con una frase corta para cada una. */
    opciones() {
      return {
        idiomas: IDIOMAS.map(({ valor, nombre }) => ({ valor, nombre })),
        temas: TEMAS.map(({ valor, nombre, descripcion }) => ({ valor, nombre, descripcion })),
        notificaciones: NOTIFICACIONES.map(({ tipo, nombre, descripcion, predeterminado }) => ({
          tipo,
          nombre,
          descripcion,
          predeterminado,
        })),
        privacidad: PRIVACIDAD.map(({ clave, nombre, descripcion, predeterminado }) => ({
          clave,
          nombre,
          descripcion,
          predeterminado,
        })),
      };
    },
  };
}

module.exports = { createPreferenciasService };
