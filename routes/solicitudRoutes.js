const rateLimit=require('../middleware/rateLimit');
// patitas-glew-api/routes/solicitudRoutes.js

const express = require("express");

const { auth } = require("../middleware/auth");

const animalController = require(
  "../controllers/animalController"
);

// ====================================================
// RUTAS PÚBLICAS DE SOLICITUDES
// Se montan en: /api/solicitudes
// ====================================================

const publicRouter = express.Router();

// Enviar una solicitud de adopción
// POST /api/solicitudes
publicRouter.post(
  "/",
  rateLimit({max:8}),
  animalController.crearSolicitudAdopcion
);

// ====================================================
// RUTAS PRIVADAS DE SOLICITUDES
// Se montan en: /api/admin/solicitudes
// ====================================================

const privateRouter = express.Router();

// Todas las rutas administrativas requieren token
privateRouter.use(auth);

// ----------------------------------------------------
// Listar solicitudes de la organización
// GET /api/admin/solicitudes
// ----------------------------------------------------

privateRouter.get(
  "/",
  animalController.getMySolicitudes
);

// ----------------------------------------------------
// Obtener detalle de una solicitud
// GET /api/admin/solicitudes/:id
// ----------------------------------------------------

privateRouter.get(
  "/:id",
  animalController.getMySolicitudById
);

// ----------------------------------------------------
// Cambiar estado de una solicitud
// PATCH /api/admin/solicitudes/:id/estado
// ----------------------------------------------------

privateRouter.patch(
  "/:id/estado",
  animalController.updateSolicitudEstado
);

// ----------------------------------------------------
// Concretar una adopción
// PATCH /api/admin/solicitudes/:id/concretar
// ----------------------------------------------------

privateRouter.patch(
  "/:id/concretar",
  animalController.concretarSolicitudAdopcion
);

module.exports = {
  public: publicRouter,
  private: privateRouter,
};