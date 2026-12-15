// ACC-05: respuestas del perfil del pasajero registrado.
function createPerfilController(service, { exponerCodigoVerificacion = false } = {}) {
  return {
    obtener: async (req, res) => {
      res.json({ data: await service.obtener(req.auth) });
    },

    actualizar: async (req, res) => {
      res.json({ data: await service.actualizar(req.auth, req.datos.body) });
    },

    solicitarCambioCorreo: async (req, res) => {
      try {
        const { codigo, ...data } = await service.solicitarCambioCorreo(
          req.auth,
          req.datos.body.correo,
        );
        // Sin servicio de correo, en desarrollo se devuelve el código para poder probar.
        if (exponerCodigoVerificacion) data.codigo_desarrollo = codigo;
        res.json({ data });
      } catch (error) {
        if (error.retryAfterSegundos) res.set('Retry-After', String(error.retryAfterSegundos));
        throw error;
      }
    },

    confirmarCambioCorreo: async (req, res) => {
      try {
        res.json({
          data: await service.confirmarCambioCorreo(req.auth, req.datos.body.codigo),
        });
      } catch (error) {
        if (error.retryAfterSegundos) res.set('Retry-After', String(error.retryAfterSegundos));
        throw error;
      }
    },

    cancelarCambioCorreo: async (req, res) => {
      res.json({ data: await service.cancelarCambioCorreo(req.auth) });
    },
  };
}

module.exports = { createPerfilController };
