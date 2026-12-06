const { Router } = require('express');
const { requireRole } = require('../../middleware/auth');
const { validar } = require('../../middleware/validar');
const { idParams } = require('../red/red.schemas');
const { historialQuery } = require('./historial.schemas');

/** ACC-07 (pasajero registrado): se monta en /api/v1/historial, después de autenticar. */
function createHistorialRoutes(controller) {
  const router = Router();
  const soloPasajero = requireRole('pasajero');

  router.get('/', soloPasajero, validar({ query: historialQuery }), controller.listar);
  router.get('/:id', soloPasajero, validar({ params: idParams }), controller.detalle);

  return router;
}

module.exports = { createHistorialRoutes };
