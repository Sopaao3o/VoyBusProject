// NTF-02: respuestas de la bandeja de avisos del conductor.
function createNotificacionesConductorController(service) {
  return {
    listar: async (req, res) => {
      const { notificaciones, total, no_leidas } = await service.listar(req.auth, req.datos.query);
      res.json({ data: notificaciones, meta: { total, no_leidas } });
    },

    obtener: async (req, res) => {
      res.json({ data: await service.obtener(req.auth, req.datos.params.id) });
    },

    actualizar: async (req, res) => {
      res.json({
        data: await service.actualizar(req.auth, req.datos.params.id, req.datos.body),
      });
    },

    marcarTodasLeidas: async (req, res) => {
      res.json({ data: await service.marcarTodasLeidas(req.auth) });
    },
  };
}

module.exports = { createNotificacionesConductorController };
