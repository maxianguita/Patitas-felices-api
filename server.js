// patitas-glew-api/server.js

const express = require("express");
const cors = require("cors");
const path = require("path");
const dotenv = require("dotenv");

// ====================================================
// VARIABLES DE ENTORNO
// ====================================================

dotenv.config();

// ====================================================
// IMPORTS INTERNOS
// ====================================================

const prisma = require("./prismaClient");

const authRoutes = require("./routes/authRoutes");
const animalRoutes = require("./routes/animalRoutes");
const solicitudRoutes = require("./routes/solicitudRoutes");

// ====================================================
// CONFIGURACIÓN GENERAL
// ====================================================

const app = express();

const PORT =
  process.env.PORT || 5000;

const FRONTEND_URL =
  process.env.FRONTEND_URL ||
  "http://localhost:5173";

// ====================================================
// CORS
// ====================================================

app.use(
  cors({
    origin: FRONTEND_URL,

    credentials: true,

    methods: [
      "GET",
      "POST",
      "PUT",
      "PATCH",
      "DELETE",
      "OPTIONS",
    ],

    allowedHeaders: [
      "Content-Type",
      "Authorization",
    ],
  })
);

// ====================================================
// MIDDLEWARES GENERALES
// ====================================================

app.use(
  express.json({
    limit: "10mb",
  })
);

app.use(
  express.urlencoded({
    extended: true,
    limit: "10mb",
  })
);

// ====================================================
// ARCHIVOS SUBIDOS
// ====================================================

app.use(
  "/uploads",
  express.static(
    path.join(
      __dirname,
      "uploads"
    )
  )
);

// ====================================================
// HEALTHCHECK
// ====================================================

app.get("/", (_req, res) => {
  return res.status(200).json({
    message:
      "🐾 API Patitas Glew funcionando",
  });
});

// ====================================================
// AUTENTICACIÓN
// ====================================================
//
// Ejemplos:
//
// POST /auth/login
// POST /auth/registrar-organizacion
// POST /auth/olvide-password
//

app.use(
  "/auth",
  authRoutes
);

// ====================================================
// ANIMALES PÚBLICOS
// ====================================================
//
// GET /api/animales
// GET /api/animales/:id
//

app.use(
  "/api/animales",
  animalRoutes.public
);

// ====================================================
// ANIMALES PRIVADOS
// ====================================================
//
// GET    /api/admin/animales
// GET    /api/admin/animales/:id
// POST   /api/admin/animales
// PUT    /api/admin/animales/:id
// DELETE /api/admin/animales/:id
// PATCH  /api/admin/animales/:id/adoptar
//

app.use(
  "/api/admin/animales",
  animalRoutes.private
);

// ====================================================
// SOLICITUDES DE ADOPCIÓN PÚBLICAS
// ====================================================
//
// No requieren iniciar sesión.
//
// POST /api/solicitudes
//

app.use(
  "/api/solicitudes",
  solicitudRoutes.public
);

// ====================================================
// SOLICITUDES DE ADOPCIÓN PRIVADAS
// ====================================================
//
// Requieren token.
//
// GET   /api/admin/solicitudes
// GET   /api/admin/solicitudes/:id
// PATCH /api/admin/solicitudes/:id/estado
// PATCH /api/admin/solicitudes/:id/concretar
//

app.use(
  "/api/admin/solicitudes",
  solicitudRoutes.private
);

// ====================================================
// RUTA NO ENCONTRADA
// IMPORTANTE: siempre después de las rutas
// ====================================================

app.use((req, res) => {
  return res.status(404).json({
    message:
      "Ruta no encontrada.",

    method:
      req.method,

    path:
      req.originalUrl,
  });
});

// ====================================================
// MANEJO GENERAL DE ERRORES
// IMPORTANTE: siempre al final
// ====================================================

app.use(
  (err, req, res, _next) => {
    console.error(
      "💥 Error no controlado:",
      err
    );

    // ----------------------------------------------
    // Archivo demasiado grande
    // ----------------------------------------------

    if (
      err.code ===
      "LIMIT_FILE_SIZE"
    ) {
      return res.status(400).json({
        message:
          "La imagen supera el tamaño máximo permitido.",
      });
    }

    // ----------------------------------------------
    // Errores de Multer
    // ----------------------------------------------

    if (
      err.name ===
      "MulterError"
    ) {
      return res.status(400).json({
        message:
          "Error al cargar la imagen.",

        error:
          err.message,
      });
    }

    // ----------------------------------------------
    // Error genérico
    // ----------------------------------------------

    const status =
      Number.isInteger(
        err.status
      ) &&
      err.status >= 400 &&
      err.status <= 599
        ? err.status
        : 500;

    return res
      .status(status)
      .json({
        message:
          err.message ||
          "Ocurrió un error interno en el servidor.",

        stack:
          process.env.NODE_ENV ===
          "production"
            ? undefined
            : err.stack,
      });
  }
);

// ====================================================
// CONEXIÓN A LA BASE DE DATOS
// ====================================================

let server;

const startServer = async () => {
  try {
    await prisma.$connect();

    console.log(
      "✅ Base de datos conectada"
    );

    server = app.listen(
      PORT,
      () => {
        console.log("");
        console.log(
          "=========================================="
        );

        console.log(
          "🐾 PATITAS GLEW API"
        );

        console.log(
          "=========================================="
        );

        console.log(
          `🚀 Servidor: http://localhost:${PORT}`
        );

        console.log(
          `🌐 Frontend: ${FRONTEND_URL}`
        );

        console.log("");

        console.log(
          "📌 Rutas disponibles:"
        );

        console.log(
          "   GET   /api/animales"
        );

        console.log(
          "   GET   /api/animales/:id"
        );

        console.log(
          "   GET   /api/admin/animales"
        );

        console.log(
          "   POST  /api/admin/animales"
        );

        console.log(
          "   PUT   /api/admin/animales/:id"
        );

        console.log("");

        console.log(
          "   POST  /api/solicitudes"
        );

        console.log(
          "   GET   /api/admin/solicitudes"
        );

        console.log(
          "   GET   /api/admin/solicitudes/:id"
        );

        console.log(
          "   PATCH /api/admin/solicitudes/:id/estado"
        );

        console.log(
          "   PATCH /api/admin/solicitudes/:id/concretar"
        );

        console.log(
          "=========================================="
        );

        console.log("");
      }
    );
  } catch (error) {
    console.error(
      "❌ No se pudo iniciar el servidor:",
      error
    );

    try {
      await prisma.$disconnect();
    } catch (disconnectError) {
      console.error(
        "❌ Error desconectando Prisma:",
        disconnectError
      );
    }

    process.exit(1);
  }
};

startServer();

// ====================================================
// CIERRE SEGURO
// ====================================================

const closeServer = async (
  signal
) => {
  console.log(
    `\n🛑 Señal recibida: ${signal}`
  );

  try {
    await prisma.$disconnect();

    if (server) {
      server.close(() => {
        console.log(
          "✅ Servidor cerrado correctamente"
        );

        process.exit(0);
      });

      return;
    }

    process.exit(0);
  } catch (error) {
    console.error(
      "❌ Error cerrando el servidor:",
      error
    );

    process.exit(1);
  }
};

process.on(
  "SIGINT",
  () => {
    closeServer(
      "SIGINT"
    );
  }
);

process.on(
  "SIGTERM",
  () => {
    closeServer(
      "SIGTERM"
    );
  }
);