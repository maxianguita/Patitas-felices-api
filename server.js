// patitas-glew-api/server.js

const express = require("express");
const cors = require("cors");
const path = require("path");
const dotenv = require("dotenv");

// ====================================================
// VARIABLES DE ENTORNO
// ====================================================

dotenv.config();
require('./service/runtimeConfig').validateRuntimeConfig();

// ====================================================
// IMPORTS INTERNOS
// ====================================================

const prisma = require("./prismaClient");

const authRoutes = require("./routes/authRoutes");
const animalRoutes = require("./routes/animalRoutes");
const solicitudRoutes = require("./routes/solicitudRoutes");

// ====================================================
// CONFIGURACIÓN
// ====================================================

require('./service/security').jwtSecret();
const app = express();
app.disable('x-powered-by');
if(process.env.TRUST_PROXY==='1')app.set('trust proxy',1);
app.use((_req,res,next)=>{res.set('X-Content-Type-Options','nosniff');res.set('Referrer-Policy','strict-origin-when-cross-origin');next();});

const PORT = process.env.PORT || 5000;

const FRONTEND_URL =
  process.env.FRONTEND_URL || "http://localhost:5173";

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
// MIDDLEWARES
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
    path.resolve(process.env.UPLOAD_DIR || path.join(__dirname, 'uploads'))
  )
);

// ====================================================
// HEALTHCHECK
// ====================================================

app.get('/healthz',async(_req,res)=>{
  res.set('Cache-Control','no-store');
  try{await prisma.$queryRaw`SELECT 1`;res.json({status:'ok'});}
  catch{res.status(503).json({status:'unavailable'});}
});

app.get("/", (_req, res) => {
  res.status(200).json({
    message: "🐾 API Patitas Glew funcionando",
  });
});

// ====================================================
// AUTENTICACIÓN
// ====================================================

app.use(
  "/auth",
  authRoutes
);

// ====================================================
// ANIMALES PÚBLICOS
// ====================================================

app.use(
  "/api/animales",
  animalRoutes.public
);

// ====================================================
// ANIMALES PRIVADOS
// ====================================================

app.use(
  "/api/admin/animales",
  animalRoutes.private
);

// ====================================================
// SOLICITUDES PÚBLICAS
// ====================================================

app.use(
  "/api/solicitudes",
  solicitudRoutes.public
);

// ====================================================
// SOLICITUDES PRIVADAS
// ====================================================

app.use(
  "/api/admin/solicitudes",
  solicitudRoutes.private
);

// ====================================================
// RUTA NO ENCONTRADA
// ====================================================

app.use('/api',require('./routes/communityRoutes').router);
app.use('/api',require('./routes/foundRoutes').router);
app.use('/api',require('./routes/activityRoutes'));
app.use('/compartir',require('./routes/shareRoutes'));

app.use((req, res) => {
  res.status(404).json({
    message: "Ruta no encontrada.",
    method: req.method,
    path: req.path.startsWith('/api/seguimiento/')?'/api/seguimiento/[privado]':req.path,
  });
});

// ====================================================
// MANEJO GENERAL DE ERRORES
// ====================================================

app.use((err, req, res, _next) => {
  console.error(
    "💥 Error no controlado:",
    err
  );

  if (err.code === "LIMIT_FILE_SIZE") {
    return res.status(400).json({
      message:
        "La imagen supera el tamaño máximo permitido.",
    });
  }

  if (err.name === "MulterError") {
    return res.status(400).json({
      message:
        "Error al cargar la imagen.",
      error: err.message,
    });
  }

  const status =
    Number.isInteger(err.status) &&
    err.status >= 400 &&
    err.status <= 599
      ? err.status
      : 500;

  res.status(status).json({
    message:
      err.message ||
      "Ocurrió un error interno en el servidor.",

    stack:
      process.env.NODE_ENV === "production"
        ? undefined
        : err.stack,
  });
});

// ====================================================
// INICIAR SERVIDOR
// ====================================================

let server = null;

async function startServer() {
  try {
    console.log("🔄 Conectando a PostgreSQL...");

    await prisma.$connect();

    console.log("✅ Base de datos conectada");

    server = app.listen(PORT, () => {
      console.log("");
      console.log(
        "=========================================="
      );
      console.log("🐾 PATITAS GLEW API");
      console.log(
        "=========================================="
      );

      console.log(
        `🚀 Backend:  http://localhost:${PORT}`
      );

      console.log(
        `🌐 Frontend: ${FRONTEND_URL}`
      );

      console.log("");
      console.log("📌 Rutas:");

      console.log(
        "   GET    /api/animales"
      );

      console.log(
        "   GET    /api/animales/:id"
      );

      console.log(
        "   GET    /api/admin/animales"
      );

      console.log(
        "   POST   /api/admin/animales"
      );

      console.log(
        "   PUT    /api/admin/animales/:id"
      );

      console.log(
        "   DELETE /api/admin/animales/:id"
      );

      console.log("");
      console.log(
        "   POST   /api/solicitudes"
      );

      console.log(
        "   GET    /api/admin/solicitudes"
      );

      console.log(
        "   GET    /api/admin/solicitudes/:id"
      );

      console.log(
        "   PATCH  /api/admin/solicitudes/:id/estado"
      );

      console.log(
        "   PATCH  /api/admin/solicitudes/:id/concretar"
      );

      console.log(
        "=========================================="
      );
      console.log("");
    });

    // Por si el puerto está ocupado u ocurre
    // otro error al iniciar Express.
    server.on("error", (error) => {
      console.error(
        "❌ Error del servidor:",
        error
      );
    });

  } catch (error) {
    console.error(
      "❌ Error iniciando Patitas Glew API:"
    );

    console.error(error);

    process.exitCode = 1;
  }
}

// ====================================================
// CIERRE SEGURO
// ====================================================

async function shutdown(signal) {
  console.log(
    `\n🛑 Cerrando servidor (${signal})...`
  );

  try {
    await prisma.$disconnect();

    console.log(
      "✅ Prisma desconectado"
    );

    if (server) {
      server.close(() => {
        console.log(
          "✅ Servidor cerrado correctamente"
        );
      });
    }

  } catch (error) {
    console.error(
      "❌ Error cerrando servidor:",
      error
    );
  }
}

process.on("SIGINT", async () => {
  await shutdown("SIGINT");
  process.exit(0);
});

process.on("SIGTERM", async () => {
  await shutdown("SIGTERM");
  process.exit(0);
});

// ====================================================
// ERRORES NO CAPTURADOS
// ====================================================

process.on(
  "unhandledRejection",
  (reason) => {
    console.error(
      "❌ Promesa rechazada sin manejar:"
    );

    console.error(reason);
  }
);

process.on(
  "uncaughtException",
  (error) => {
    console.error(
      "❌ Excepción no capturada:"
    );

    console.error(error);
  }
);

// ====================================================
// EJECUTAR
// ====================================================

if(require.main===module)startServer();
module.exports=app;
