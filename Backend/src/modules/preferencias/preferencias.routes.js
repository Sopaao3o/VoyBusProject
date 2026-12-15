const { Router } = require('express');
const { validar } = require('../../middleware/validar');
const { actualizarPreferenciasBody } = require('./preferencias.schemas');

/** ACC-06: preferencias de la cuenta. Se monta en /api/v1/preferencias después de autenticar. */
function createPreferenciasRoutes(controller) {
  const router = Router();

  router.get('/', controller.obtener);
  router.patch('/', validar({ body: actualizarPreferenciasBody }), controller.actualizar);
  router.post('/restablecer', controller.restablecer);
  router.get('/opciones', controller.opciones);

  return router;
}

module.exports = { createPreferenciasRoutes };
