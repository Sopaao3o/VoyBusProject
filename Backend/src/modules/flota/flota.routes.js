const { Router } = require('express');
const { requireRole } = require('../../middleware/auth');
const { validar } = require('../../middleware/validar');
const { idParams } = require('../red/red.schemas');
const {
  conductorBody,
  conductorCambios,
  habilitacionBody,
  estadoVehiculoBody,
  vehiculoBody,
  vehiculoCambios,
  listarConductoresQuery,
  listarVehiculosQuery,
} = require('./flota.schemas');

/** ADM-02 (administrador): se monta en /api/v1/admin/flota. */
function createFlotaRoutes(c) {
  const router = Router();
  router.use(requireRole('administrador'));
  const id = validar({ params: idParams });

  // Conductores: registro, edición, consulta y habilitación de la cuenta.
  router.get('/conductores', validar({ query: listarConductoresQuery }), c.listarConductores);
  router.post('/conductores', validar({ body: conductorBody }), c.crearConductor);
  router.get('/conductores/:id', id, c.obtenerConductor);
  router.put(
    '/conductores/:id',
    validar({ params: idParams, body: conductorCambios }),
    c.editarConductor,
  );
  router.put(
    '/conductores/:id/habilitacion',
    validar({ params: idParams, body: habilitacionBody }),
    c.habilitarConductor,
  );

  // Vehículos: registro y edición de datos; el estado y la habilitación tienen su propia ruta.
  router.get('/vehiculos', validar({ query: listarVehiculosQuery }), c.listarVehiculos);
  router.post('/vehiculos', validar({ body: vehiculoBody }), c.crearVehiculo);
  router.get('/vehiculos/:id', id, c.obtenerVehiculo);
  router.put(
    '/vehiculos/:id',
    validar({ params: idParams, body: vehiculoCambios }),
    c.editarVehiculo,
  );
  router.put(
    '/vehiculos/:id/estado',
    validar({ params: idParams, body: estadoVehiculoBody }),
    c.cambiarEstadoVehiculo,
  );
  router.put(
    '/vehiculos/:id/habilitacion',
    validar({ params: idParams, body: habilitacionBody }),
    c.habilitarVehiculo,
  );

  return router;
}

module.exports = { createFlotaRoutes };
