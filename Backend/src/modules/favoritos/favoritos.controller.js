function createFavoritosController(service) {
  return {
    listarParaderos: async (req, res) => {
      const paraderos = await service.listarParaderos(req.auth);
      res.json({ data: paraderos, meta: { total: paraderos.length } });
    },
    agregarParadero: async (req, res) => {
      res.json({ data: await service.agregarParadero(req.auth, req.datos.params.id) });
    },
    quitarParadero: async (req, res) => {
      res.json({ data: await service.quitarParadero(req.auth, req.datos.params.id) });
    },
    listarLineas: async (req, res) => {
      const lineas = await service.listarLineas(req.auth);
      res.json({ data: lineas, meta: { total: lineas.length } });
    },
    agregarLinea: async (req, res) => {
      res.json({ data: await service.agregarLinea(req.auth, req.datos.params.id) });
    },
    quitarLinea: async (req, res) => {
      res.json({ data: await service.quitarLinea(req.auth, req.datos.params.id) });
    },
  };
}

module.exports = { createFavoritosController };
