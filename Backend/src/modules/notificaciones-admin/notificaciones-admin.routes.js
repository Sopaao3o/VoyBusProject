const { Router } = require('express');
const { requireRole } = require('../../middleware/auth');
const { validar } = require('../../middleware/validar');
const { idParams } = require('../red/red.schemas');
const { listarQuery, actualizarBody } = require('./notificaciones-admin.schemas');

/**
 * NTF-03 (administrador): se monta en /api/v1/admin/notificaciones después de autenticar.
 * Cada administrador ve y modifica solo sus propios avisos.
 */
function createNotificacionesAdminRoutes(controller) {
  const router = Router();
  const soloAdministrador = requireRole('administrador');
  const id = validar({ params: idParams });

  router.get('/', soloAdministrador, validar({ query: listarQuery }), controller.listar);
  router.patch('/leidas', soloAdministrador, controller.marcarTodasLeidas);
  router.get('/:id', soloAdministrador, id, controller.obtener);
  router.patch(
    '/:id',
    soloAdministrador,
    validar({ params: idParams, body: actualizarBody }),
    controller.actualizar,
  );

  return router;
}

module.exports = { createNotificacionesAdminRoutes };
