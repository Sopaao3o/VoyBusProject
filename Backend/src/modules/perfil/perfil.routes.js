const { Router } = require('express');
const { requireRole } = require('../../middleware/auth');
const { validar } = require('../../middleware/validar');
const { actualizarPerfilBody, solicitarCorreoBody, codigoCorreoBody } = require('./perfil.schemas');

/** ACC-05: perfil del pasajero registrado. Se monta en /api/v1/perfil después de autenticar. */
function createPerfilRoutes(controller) {
  const router = Router();
  const soloPasajero = requireRole('pasajero');

  router.get('/', soloPasajero, controller.obtener);
  router.patch('/', soloPasajero, validar({ body: actualizarPerfilBody }), controller.actualizar);

  // ACC-05: el correo nuevo se verifica antes de reemplazar al anterior.
  router.post(
    '/correo',
    soloPasajero,
    validar({ body: solicitarCorreoBody }),
    controller.solicitarCambioCorreo,
  );
  router.post(
    '/correo/verificar',
    soloPasajero,
    validar({ body: codigoCorreoBody }),
    controller.confirmarCambioCorreo,
  );
  router.delete('/correo/pendiente', soloPasajero, controller.cancelarCambioCorreo);

  return router;
}

module.exports = { createPerfilRoutes };
