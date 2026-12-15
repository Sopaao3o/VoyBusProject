// ACC-06: respuestas de las preferencias de cuenta.
function createPreferenciasController(service) {
  return {
    obtener: async (req, res) => {
      res.json({ data: await service.obtener(req.auth) });
    },

    actualizar: async (req, res) => {
      res.json({ data: await service.actualizar(req.auth, req.datos.body) });
    },

    restablecer: async (req, res) => {
      res.json({ data: await service.restablecer(req.auth) });
    },

    opciones: async (_req, res) => {
      res.json({ data: service.opciones() });
    },
  };
}

module.exports = { createPreferenciasController };
