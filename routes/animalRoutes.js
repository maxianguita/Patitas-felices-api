// patitas-glew-api/routes/animalRoutes.js

const express = require("express");

const upload = require("../uploads/uploadMiddleware");
const { auth } = require("../middleware/auth");
const animalController = require("../controllers/animalController");

console.log(
  "getAllAnimals:",
  typeof animalController.getAllAnimals
);


// ====================================================
// RUTAS PÚBLICAS
// Se montan en: /api/animales
// ====================================================

const publicRouter = express.Router();

// Obtener animales publicados y disponibles
publicRouter.get(
  "/",
  animalController.getAllAnimals
);

// Obtener el detalle público de un animal
publicRouter.get(
  "/:id",
  animalController.getAnimalById
);

// ====================================================
// RUTAS PRIVADAS
// Se montan en: /api/admin/animales
// ====================================================

const privateRouter = express.Router();

// Todas las rutas desde este punto requieren token
privateRouter.use(auth);

// Obtener solamente los animales de la organización
privateRouter.get(
  "/",
  animalController.getMyAnimals
);

// Obtener un animal propio por ID
privateRouter.get(
  "/:id",
  animalController.getMyAnimalById
);

// Crear un animal para la organización autenticada
privateRouter.post(
  "/",
  upload.fields([{name:"imagen",maxCount:1},{name:"fotos",maxCount:6}]),
  animalController.createAnimal
);

// Actualizar un animal de la organización
privateRouter.put(
  "/:id",
  upload.fields([{name:"imagen",maxCount:1},{name:"fotos",maxCount:6}]),
  animalController.updateAnimal
);

// Eliminar un animal de la organización
privateRouter.delete(
  "/:id",
  animalController.deleteAnimal
);

// Marcar un animal propio como adoptado
privateRouter.patch(
  "/:id/adoptar",
  animalController.adoptarAnimal
);

module.exports = {
  public: publicRouter,
  private: privateRouter,
};