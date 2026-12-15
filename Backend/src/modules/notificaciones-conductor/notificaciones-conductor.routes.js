const { Router } = require('express');
const { requireRole } = require('../../middleware/auth');
const { validar } = require('../../middleware/validar');
const { idParams } = require('../red/red.schemas');
const { listarQuery, actualizarBody } = require('./notificaciones-conductor.schemas');

/**
 * NTF-02 (conductor): se monta en /api/v1/conductor/notificaciones después de autenticar.
 * Cada conductor ve y modifica solo sus propios avisos.
 */
function createNotificacionesConductorRoutes(controller) {
  const router = Router();
  const soloConductor = requireRole('conductor');
  const id = validar({ params: idParams });

  router.get('/', soloConductor, validar({ query: listarQuery }), controller.listar);
  router.patch('/leidas', soloConductor, controller.marcarTodasLeidas);
  router.get('/:id', soloConductor, id, controller.obtener);
  router.patch(
    '/:id',
    soloConductor,
    validar({ params: idParams, body: actualizarBody }),
    controller.actualizar,
  );

  return router;
}

module.exports = { createNotificacionesConductorRoutes };
