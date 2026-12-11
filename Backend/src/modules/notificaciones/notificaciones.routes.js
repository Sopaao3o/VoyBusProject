const { Router } = require('express');
const { requireRole } = require('../../middleware/auth');
const { validar } = require('../../middleware/validar');
const { idParams } = require('../red/red.schemas');
const { listarQuery, actualizarBody } = require('./notificaciones.schemas');

/**
 * NTF-01 (pasajero registrado o invitado): se monta en /api/v1/notificaciones después de
 * autenticar. Los invitados reciben solo los avisos de su viaje; los favoritos exigen cuenta.
 */
function createNotificacionesRoutes(controller) {
  const router = Router();
  const soloPasajero = requireRole('pasajero');
  const id = validar({ params: idParams });

  router.get('/', soloPasajero, validar({ query: listarQuery }), controller.listar);
  router.patch('/leidas', soloPasajero, controller.marcarTodasLeidas);
  router.get('/:id', soloPasajero, id, controller.obtener);
  router.patch(
    '/:id',
    soloPasajero,
    validar({ params: idParams, body: actualizarBody }),
    controller.actualizar,
  );

  return router;
}

module.exports = { createNotificacionesRoutes };
