// ACC-07: respuestas del historial personal.
function createHistorialController(service) {
  return {
    listar: async (req, res) => {
      const filtros = req.datos.query;
      const data = await service.listar(req.auth, filtros);
      res.json({
        data,
        meta: {
          total: data.length,
          filtros: {
            fecha: filtros.fecha ?? null,
            linea_id: filtros.linea_id ?? null,
          },
        },
      });
    },

    detalle: async (req, res) => {
      res.json({ data: await service.detalle(req.auth, req.datos.params.id) });
    },
  };
}

module.exports = { createHistorialController };
