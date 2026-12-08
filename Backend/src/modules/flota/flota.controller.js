// ADM-02: el controlador solo traduce HTTP ↔ servicio.
const { usuarioActual } = require('../../middleware/auth');

/** @param {ReturnType<import('./flota.service').createFlotaService>} service */
function createFlotaController(service) {
  return {
    // ── Conductores ──
    listarConductores: async (req, res) => {
      const data = await service.listarConductores(req.datos.query);
      res.json({ data, meta: { total: data.length } });
    },
    obtenerConductor: async (req, res) =>
      res.json({ data: await service.obtenerConductor(req.datos.params.id) }),
    crearConductor: async (req, res) =>
      res.status(201).json({ data: await service.crearConductor(req.datos.body) }),
    editarConductor: async (req, res) =>
      res.json({
        data: await service.editarConductor(req.datos.params.id, req.datos.body),
      }),
    habilitarConductor: async (req, res) =>
      res.json({
        data: await service.habilitarConductor(req.datos.params.id, req.datos.body.habilitado),
      }),

    // ── Vehículos ──
    listarVehiculos: async (req, res) => {
      const data = await service.listarVehiculos(req.datos.query);
      res.json({ data, meta: { total: data.length } });
    },
    obtenerVehiculo: async (req, res) =>
      res.json({ data: await service.obtenerVehiculo(req.datos.params.id) }),
    crearVehiculo: async (req, res) =>
      res.status(201).json({ data: await service.crearVehiculo(req.datos.body) }),
    editarVehiculo: async (req, res) =>
      res.json({
        data: await service.editarVehiculo(req.datos.params.id, req.datos.body),
      }),
    cambiarEstadoVehiculo: async (req, res) =>
      res.json({
        data: await service.cambiarEstadoVehiculo(
          usuarioActual(req),
          req.datos.params.id,
          req.datos.body,
        ),
      }),
    habilitarVehiculo: async (req, res) =>
      res.json({
        data: await service.habilitarVehiculo(req.datos.params.id, req.datos.body.habilitado),
      }),
  };
}

module.exports = { createFlotaController };
