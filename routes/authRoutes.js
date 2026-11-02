// routes/authRoutes.js

const { jwtSecret } = require('../service/security');
const { sendLink } = require('../service/transactionalEmail');
const rateLimit = require('../middleware/rateLimit');
const router = require("express").Router();
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");

const prisma = require("../prismaClient");
const { auth } = require("../middleware/auth");

const MENSAJE_RECUPERACION =
  "Si el correo está registrado, recibirás instrucciones para restablecer tu contraseña.";

const normalizarEmail = (email) =>
  String(email || "").trim().toLowerCase();

const crearHashToken = (token) =>
  crypto.createHash("sha256").update(token).digest("hex");

// ----------------------------------------------------
// Crear administrador inicial
// POST /auth/seed-admin
// ----------------------------------------------------

// Bootstrap is available only through scripts/bootstrap-admin.js.

// ----------------------------------------------------
// Iniciar sesión
// POST /auth/login
// ----------------------------------------------------

router.post("/login", rateLimit(), async (req, res) => {
  try {
    const email = normalizarEmail(req.body.email);
    const password = String(req.body.password || "");

    if (!email || !password) {
      return res.status(400).json({
        message: "Email y contraseña son obligatorios.",
      });
    }

    const usuario = await prisma.usuario.findUnique({
      where: { email },
    });

    if (!usuario) {
      return res.status(401).json({
        message: "Credenciales inválidas.",
      });
    }

    if (!usuario.activo) {
      return res.status(403).json({
        message: "La cuenta se encuentra desactivada.",
      });
    }

    const organizacion = usuario.organizacionId ? await prisma.organizacion.findUnique({where:{id:usuario.organizacionId}}) : null;
    if (organizacion && organizacion.estado !== 'activa') return res.status(403).json({message:'La organización está pendiente de aprobación o suspendida.'});
    const passwordCorrecta = await bcrypt.compare(
      password,
      usuario.password
    );

    if (!passwordCorrecta) {
      return res.status(401).json({
        message: "Credenciales inválidas.",
      });
    }

    const token = jwt.sign(
      {
        id: usuario.id,
        version: usuario.tokenVersion,
        email: usuario.email,
        rol: usuario.rol,
        organizacionId: usuario.organizacionId,
      },
      jwtSecret(),
      {
        expiresIn: "8h",
      }
    );

    return res.json({
      token,
      user: {
        id: usuario.id,
        nombre: usuario.nombre,
        email: usuario.email,
        rol: usuario.rol,
        organizacionId: usuario.organizacionId,
      },
    });
  } catch (error) {
    console.error("Error iniciando sesión:", error);

    return res.status(500).json({
      message: "No se pudo iniciar sesión.",
    });
  }
});

// ----------------------------------------------------
// Solicitar recuperación
// POST /auth/olvide-password
// ----------------------------------------------------

router.post("/olvide-password", rateLimit({max:5}), async (req, res) => {
  try {
    const email = normalizarEmail(req.body.email);

    if (!email) {
      return res.status(400).json({
        message: "El correo electrónico es obligatorio.",
      });
    }

    const usuario = await prisma.usuario.findUnique({
      where: { email },
    });

    /*
      Respondemos lo mismo aunque el correo no exista.
      De esta manera no revelamos qué correos están registrados.
    */
    if (!usuario || !usuario.activo) {
      return res.status(200).json({
        message: MENSAJE_RECUPERACION,
      });
    }

    // Token que irá dentro del enlace
    const token = crypto.randomBytes(32).toString("hex");

    // En la base solo guardamos el hash del token
    const resetTokenHash = crearHashToken(token);

    // El enlace será válido durante 30 minutos
    const resetTokenExpira = new Date(
      Date.now() + 30 * 60 * 1000
    );

    await prisma.usuario.update({
      where: {
        id: usuario.id,
      },
      data: {
        resetTokenHash,
        resetTokenExpira,
      },
    });

    const frontendUrl =
      process.env.FRONTEND_URL || "http://localhost:5173";

    const enlaceRecuperacion =
      `${frontendUrl}/admin/restablecer-password` +
      `?token=${encodeURIComponent(token)}`;

    try {
      await sendLink({to:usuario.email,subject:'Recuperar tu acceso a Patitas Glew',message:'Recibimos un pedido para cambiar tu contraseña. El enlace vence en 30 minutos. Si no lo solicitaste, ignorá este correo.',url:enlaceRecuperacion,label:'Crear nueva contraseña'});
    } catch { console.error('No se pudo entregar el correo de recuperación.'); }
    return res.status(200).json({message:MENSAJE_RECUPERACION});
  } catch (error) {
    console.error(
      "Error solicitando recuperación de contraseña:",
      error
    );

    return res.status(500).json({
      message:
        "No se pudo solicitar la recuperación de contraseña.",
    });
  }
});

// ----------------------------------------------------
// Restablecer contraseña con token
// POST /auth/restablecer-password
// ----------------------------------------------------

router.post("/restablecer-password", rateLimit(), async (req, res) => {
  try {
    const token = String(req.body.token || "").trim();
    const nuevaPassword = String(
      req.body.nuevaPassword || ""
    );

    if (!token || !nuevaPassword) {
      return res.status(400).json({
        message:
          "El token y la nueva contraseña son obligatorios.",
      });
    }

    if (nuevaPassword.length < 8) {
      return res.status(400).json({
        message:
          "La contraseña debe tener al menos 8 caracteres.",
      });
    }

    const resetTokenHash = crearHashToken(token);

    const usuario = await prisma.usuario.findFirst({
      where: {
        resetTokenHash,
        resetTokenExpira: {
          gt: new Date(),
        },
        activo: true,
      },
    });

    if (!usuario) {
      return res.status(400).json({
        message:
          "El enlace de recuperación es inválido o venció.",
      });
    }

    const passwordHash = await bcrypt.hash(
      nuevaPassword,
      10
    );

    const consumed=await prisma.usuario.updateMany({
      where: {
        id: usuario.id,resetTokenHash,resetTokenExpira:{gt:new Date()},
      },
      data: {
        password: passwordHash,
        tokenVersion: {increment:1},
        resetTokenHash: null,
        resetTokenExpira: null,
      },
    });

    if(consumed.count!==1)return res.status(400).json({message:'El enlace ya fue usado o venció.'});

    return res.status(200).json({
      message:
        "La contraseña fue restablecida correctamente.",
    });
  } catch (error) {
    console.error(
      "Error restableciendo contraseña:",
      error
    );

    return res.status(500).json({
      message: "No se pudo restablecer la contraseña.",
    });
  }
});

// ----------------------------------------------------
// Cambiar contraseña con sesión iniciada
// PATCH /auth/cambiar-password
// ----------------------------------------------------

router.patch(
  "/cambiar-password",
  auth,
  async (req, res) => {
    try {
      const passwordActual = String(
        req.body.passwordActual || ""
      );

      const nuevaPassword = String(
        req.body.nuevaPassword || ""
      );

      if (!passwordActual || !nuevaPassword) {
        return res.status(400).json({
          message:
            "La contraseña actual y la nueva son obligatorias.",
        });
      }

      if (nuevaPassword.length < 8) {
        return res.status(400).json({
          message:
            "La nueva contraseña debe tener al menos 8 caracteres.",
        });
      }

      if (passwordActual === nuevaPassword) {
        return res.status(400).json({
          message:
            "La nueva contraseña debe ser diferente de la actual.",
        });
      }

      const usuario = await prisma.usuario.findUnique({
        where: {
          id: req.user.id,
        },
      });

      if (!usuario || !usuario.activo) {
        return res.status(404).json({
          message: "Usuario no encontrado.",
        });
      }

      const passwordCorrecta = await bcrypt.compare(
        passwordActual,
        usuario.password
      );

      if (!passwordCorrecta) {
        return res.status(401).json({
          message: "La contraseña actual es incorrecta.",
        });
      }

      const passwordHash = await bcrypt.hash(
        nuevaPassword,
        10
      );

      await prisma.usuario.update({
        where: {
          id: usuario.id,
        },
        data: {
          password: passwordHash,
        tokenVersion: {increment:1},
          resetTokenHash: null,
          resetTokenExpira: null,
        },
      });

      return res.status(200).json({
        message:
          "La contraseña fue modificada correctamente.",
      });
    } catch (error) {
      console.error(
        "Error cambiando contraseña:",
        error
      );

      return res.status(500).json({
        message: "No se pudo cambiar la contraseña.",
      });
    }
  }
);

// ----------------------------------------------------
// Registrar organización y usuario administrador
// POST /auth/registrar-organizacion
// ----------------------------------------------------

router.post(
  "/registrar-organizacion",
  rateLimit({max:5}),
  async (req, res) => {
    try {
      const {
        nombreOrganizacion,
        emailOrganizacion,
        telefono,
        localidad,
        provincia,
        nombreAdministrador,
        emailAdministrador,
        password,
      } = req.body || {};

      const organizacionNombre = String(
        nombreOrganizacion || ""
      ).trim();

      const organizacionEmail =
        normalizarEmail(emailOrganizacion);

      const administradorNombre = String(
        nombreAdministrador || ""
      ).trim();

      const administradorEmail =
        normalizarEmail(emailAdministrador);

      const passwordTexto = String(
        password || ""
      );

      if (
        !organizacionNombre ||
        !organizacionEmail ||
        !administradorNombre ||
        !administradorEmail ||
        !passwordTexto
      ) {
        return res.status(400).json({
          message:
            "Completá los datos obligatorios de la organización y del administrador.",
        });
      }

      if (passwordTexto.length < 8) {
        return res.status(400).json({
          message:
            "La contraseña debe tener al menos 8 caracteres.",
        });
      }

      const organizacionExistente =
        await prisma.organizacion.findUnique({
          where: {
            email: organizacionEmail,
          },
        });

      if (organizacionExistente) {
        return res.status(409).json({
          message:
            "Ya existe una organización registrada con ese correo.",
        });
      }

      const usuarioExistente =
        await prisma.usuario.findUnique({
          where: {
            email: administradorEmail,
          },
        });

      if (usuarioExistente) {
        return res.status(409).json({
          message:
            "Ya existe un usuario registrado con ese correo.",
        });
      }

      const passwordHash =
        await bcrypt.hash(
          passwordTexto,
          10
        );

      const resultado =
        await prisma.$transaction(
          async (transaction) => {
            const organizacion =
              await transaction.organizacion.create({
                data: {
                  nombre:
                    organizacionNombre,

                  email:
                    organizacionEmail,

                  telefono:
                    String(
                      telefono || ""
                    ).trim() || null,

                  localidad:
                    String(
                      localidad || ""
                    ).trim() || null,

                  provincia:
                    String(
                      provincia || ""
                    ).trim() || null,

                  estado: "pendiente",
                },
              });

            const usuario =
              await transaction.usuario.create({
                data: {
                  nombre:
                    administradorNombre,

                  email:
                    administradorEmail,

                  password:
                    passwordHash,

                  rol: "admin",
                  activo: true,

                  organizacionId:
                    organizacion.id,
                },
              });

            return {
              organizacion,
              usuario,
            };
          }
        );

      return res.status(201).json({
        message:
          "La organización y el administrador fueron creados correctamente.",

        organizacion: {
          id:
            resultado.organizacion.id,

          nombre:
            resultado.organizacion.nombre,

          email:
            resultado.organizacion.email,

          estado:
            resultado.organizacion.estado,
        },

        usuario: {
          id:
            resultado.usuario.id,

          nombre:
            resultado.usuario.nombre,

          email:
            resultado.usuario.email,

          rol:
            resultado.usuario.rol,

          organizacionId:
            resultado.usuario
              .organizacionId,
        },
      });
    } catch (error) {
      console.error(
        "Error registrando organización:",
        error
      );

      if (error.code === "P2002") {
        return res.status(409).json({
          message:
            "El correo de la organización o del administrador ya está registrado.",
        });
      }

      return res.status(500).json({
        message:
          "No se pudo registrar la organización.",
      });
    }
  }
);


module.exports = router;