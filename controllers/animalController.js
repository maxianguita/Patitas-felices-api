// patitas-glew-api/controllers/animalController.js

const prisma = require("../prismaClient");

// ----------------------------------------------------
// Configuración
// ----------------------------------------------------

const ALLOWED_SORT = new Set([
  "fechaRescate",
  "nombre",
  "tipo",
  "estado",
  "id",
]);

const ALLOWED_DIR = new Set(["asc", "desc"]);

// ----------------------------------------------------
// Helpers
// ----------------------------------------------------

const toInt = (value, defaultValue) => {
  const number = Number(value);

  return Number.isFinite(number) && number > 0
    ? number
    : defaultValue;
};

const toBoolMaybe = (value) => {
  if (value === true || value === "true") {
    return true;
  }

  if (value === false || value === "false") {
    return false;
  }

  return undefined;
};

const limpiarTextoOpcional = (value) => {
  if (value === undefined) {
    return undefined;
  }

  if (value === null) {
    return null;
  }

  const texto = String(value).trim();

  return texto || null;
};

const obtenerOrganizacionId = (req) => {
  const organizacionId = Number(
    req.user?.organizacionId
  );

  if (
    !Number.isInteger(organizacionId) ||
    organizacionId <= 0
  ) {
    return null;
  }

  return organizacionId;
};

const resolverImagen = (animal) => {
  if (!animal) {
    return animal;
  }

  return {
    ...animal,

    imageUrl:
      animal.imageUrl ||
      (animal.imagen
        ? `/uploads/${animal.imagen}`
        : null),
  };
};

// ====================================================
// RUTAS PÚBLICAS
// ====================================================

// ----------------------------------------------------
// Obtener animales públicos
// GET /api/animales
// ----------------------------------------------------

const getAllAnimals = async (req, res) => {
  try {
    const page = toInt(req.query.page, 1);

    const pageSize = Math.min(
      toInt(req.query.pageSize, 10),
      100
    );

    const estado = req.query.estado
      ? String(req.query.estado).trim()
      : undefined;

    const tipo = req.query.tipo
      ? String(req.query.tipo).trim()
      : undefined;

    const q = req.query.q
      ? String(req.query.q).trim()
      : undefined;

    let sort = String(
      req.query.sort || "fechaRescate"
    ).trim();

    let dir = String(
      req.query.dir || "desc"
    )
      .trim()
      .toLowerCase();

    if (!ALLOWED_SORT.has(sort)) {
      sort = "fechaRescate";
    }

    if (!ALLOWED_DIR.has(dir)) {
      dir = "desc";
    }

    const where = {
      publicado: true,
      adoptado: false,

      ...(estado
        ? {
            estado,
          }
        : {}),

      ...(tipo
        ? {
            tipo,
          }
        : {}),

      ...(q
        ? {
            nombre: {
              contains: q,
              mode: "insensitive",
            },
          }
        : {}),
    };

    const skip = (page - 1) * pageSize;

    const [items, total] = await Promise.all([
      prisma.animal.findMany({
        where,

        include: {
          necesidades: true,

          organizacion: {
            select: {
              id: true,
              nombre: true,
              localidad: true,
              provincia: true,
              logo: true,
            },
          },
        },

        orderBy: [
          {
            [sort]: dir,
          },
          {
            id: "desc",
          },
        ],

        skip,
        take: pageSize,
      }),

      prisma.animal.count({
        where,
      }),
    ]);

    return res.status(200).json({
      page,
      pageSize,
      total,

      totalPages:
        total > 0
          ? Math.ceil(total / pageSize)
          : 0,

      items: items.map(resolverImagen),
    });
  } catch (error) {
    console.error(
      "Error obteniendo animales públicos:",
      error
    );

    return res.status(500).json({
      message:
        "No se pudieron obtener los animales.",
      error: error.message,
    });
  }
};

// ----------------------------------------------------
// Obtener detalle público
// GET /api/animales/:id
// ----------------------------------------------------

const getAnimalById = async (req, res) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        message: "ID inválido.",
      });
    }

    const animal = await prisma.animal.findFirst({
      where: {
        id,
        publicado: true,
        adoptado: false,
      },

      include: {
        necesidades: true,

        organizacion: {
          select: {
            id: true,
            nombre: true,
            descripcion: true,
            telefono: true,
            email: true,
            localidad: true,
            provincia: true,
            logo: true,
            instagram: true,
            facebook: true,
          },
        },
      },
    });

    if (!animal) {
      return res.status(404).json({
        message: "Animal no encontrado.",
      });
    }

    return res.status(200).json(
      resolverImagen(animal)
    );
  } catch (error) {
    console.error(
      "Error obteniendo animal:",
      error
    );

    return res.status(500).json({
      message:
        "No se pudo obtener el animal.",
      error: error.message,
    });
  }
};

// ====================================================
// RUTAS PRIVADAS DE LA ORGANIZACIÓN
// ====================================================

// ----------------------------------------------------
// Obtener animales propios
// GET /api/admin/animales
// ----------------------------------------------------

const getMyAnimals = async (req, res) => {
  try {
    const organizacionId =
      obtenerOrganizacionId(req);

    if (!organizacionId) {
      return res.status(403).json({
        message:
          "El usuario no está asociado a una organización.",
      });
    }

    const page = toInt(req.query.page, 1);

    const pageSize = Math.min(
      toInt(req.query.pageSize, 10),
      100
    );

    const adoptado = toBoolMaybe(
      req.query.adoptado
    );

    const publicado = toBoolMaybe(
      req.query.publicado
    );

    const estado = req.query.estado
      ? String(req.query.estado).trim()
      : undefined;

    const tipo = req.query.tipo
      ? String(req.query.tipo).trim()
      : undefined;

    const q = req.query.q
      ? String(req.query.q).trim()
      : undefined;

    let sort = String(
      req.query.sort || "fechaRescate"
    ).trim();

    let dir = String(
      req.query.dir || "desc"
    )
      .trim()
      .toLowerCase();

    if (!ALLOWED_SORT.has(sort)) {
      sort = "fechaRescate";
    }

    if (!ALLOWED_DIR.has(dir)) {
      dir = "desc";
    }

    const where = {
      organizacionId,

      ...(adoptado !== undefined
        ? {
            adoptado,
          }
        : {}),

      ...(publicado !== undefined
        ? {
            publicado,
          }
        : {}),

      ...(estado
        ? {
            estado,
          }
        : {}),

      ...(tipo
        ? {
            tipo,
          }
        : {}),

      ...(q
        ? {
            nombre: {
              contains: q,
              mode: "insensitive",
            },
          }
        : {}),
    };

    const skip = (page - 1) * pageSize;

    const [items, total] = await Promise.all([
      prisma.animal.findMany({
        where,

        include: {
          necesidades: true,
        },

        orderBy: [
          {
            [sort]: dir,
          },
          {
            id: "desc",
          },
        ],

        skip,
        take: pageSize,
      }),

      prisma.animal.count({
        where,
      }),
    ]);

    return res.status(200).json({
      page,
      pageSize,
      total,

      totalPages:
        total > 0
          ? Math.ceil(total / pageSize)
          : 0,

      items: items.map(resolverImagen),
    });
  } catch (error) {
    console.error(
      "Error obteniendo animales propios:",
      error
    );

    return res.status(500).json({
      message:
        "No se pudieron obtener los animales de la organización.",
      error: error.message,
    });
  }
};

// ----------------------------------------------------
// Obtener un animal propio
// GET /api/admin/animales/:id
// ----------------------------------------------------

const getMyAnimalById = async (req, res) => {
  try {
    const id = Number(req.params.id);

    const organizacionId =
      obtenerOrganizacionId(req);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        message: "ID inválido.",
      });
    }

    if (!organizacionId) {
      return res.status(403).json({
        message:
          "El usuario no está asociado a una organización.",
      });
    }

    const animal = await prisma.animal.findFirst({
      where: {
        id,
        organizacionId,
      },

      include: {
        necesidades: true,
      },
    });

    if (!animal) {
      return res.status(404).json({
        message:
          "Animal no encontrado o no pertenece a tu organización.",
      });
    }

    return res.status(200).json(
      resolverImagen(animal)
    );
  } catch (error) {
    console.error(
      "Error obteniendo animal propio:",
      error
    );

    return res.status(500).json({
      message:
        "No se pudo obtener el animal.",
      error: error.message,
    });
  }
};

// ----------------------------------------------------
// Crear animal
// POST /api/admin/animales
// ----------------------------------------------------

const createAnimal = async (req, res, next) => {
  try {
    const organizacionId =
      obtenerOrganizacionId(req);

    if (!organizacionId) {
      return res.status(403).json({
        message:
          "El usuario no está asociado a una organización.",
      });
    }

    let {
      nombre,
      estado,
      tipo,
      historia,
      imageUrl,
      publicado,
    } = req.body;

    nombre = String(nombre || "").trim();
    estado = String(estado || "").trim();
    tipo = String(tipo || "").trim();

    historia = limpiarTextoOpcional(historia);

    if (!nombre || !estado || !tipo) {
      return res.status(400).json({
        message:
          "El nombre, el estado y el tipo son obligatorios.",
      });
    }

    const filename =
      req.file?.filename || null;

    const finalImageUrl = filename
      ? `/uploads/${filename}`
      : limpiarTextoOpcional(imageUrl);

    const publicadoBoolean =
      toBoolMaybe(publicado);

    const adoptado =
      estado === "adoptado";

    const created =
      await prisma.animal.create({
        data: {
          nombre,
          estado,
          tipo,
          historia,
          imageUrl: finalImageUrl,

          publicado: adoptado
            ? false
            : publicadoBoolean !== undefined
              ? publicadoBoolean
              : true,

          adoptado,
          organizacionId,
        },

        include: {
          necesidades: true,
        },
      });

    return res.status(201).json(
      resolverImagen(created)
    );
  } catch (error) {
    console.error(
      "Error creando animal:",
      error
    );

    return next(error);
  }
};

// ----------------------------------------------------
// Actualizar animal
// PUT /api/admin/animales/:id
// ----------------------------------------------------

const updateAnimal = async (req, res, next) => {
  try {
    const id = Number(req.params.id);

    const organizacionId =
      obtenerOrganizacionId(req);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        message: "ID inválido.",
      });
    }

    if (!organizacionId) {
      return res.status(403).json({
        message:
          "El usuario no está asociado a una organización.",
      });
    }

    const animalExistente =
      await prisma.animal.findFirst({
        where: {
          id,
          organizacionId,
        },
      });

    if (!animalExistente) {
      return res.status(404).json({
        message:
          "Animal no encontrado o no pertenece a tu organización.",
      });
    }

    const {
      nombre,
      estado,
      tipo,
      historia,
      imageUrl,
      publicado,
      adoptado,
    } = req.body;

    const data = {};

    if (nombre !== undefined) {
      const valor = String(nombre).trim();

      if (!valor) {
        return res.status(400).json({
          message:
            "El nombre no puede estar vacío.",
        });
      }

      data.nombre = valor;
    }

    if (estado !== undefined) {
      const valor = String(estado).trim();

      if (!valor) {
        return res.status(400).json({
          message:
            "El estado no puede estar vacío.",
        });
      }

      data.estado = valor;

      if (valor === "adoptado") {
        data.adoptado = true;
        data.publicado = false;
      }
    }

    if (tipo !== undefined) {
      const valor = String(tipo).trim();

      if (!valor) {
        return res.status(400).json({
          message:
            "El tipo no puede estar vacío.",
        });
      }

      data.tipo = valor;
    }

    if (historia !== undefined) {
      data.historia =
        limpiarTextoOpcional(historia);
    }

    const filename = req.file?.filename;

    if (filename) {
      data.imageUrl =
        `/uploads/${filename}`;
    } else if (imageUrl !== undefined) {
      data.imageUrl =
        limpiarTextoOpcional(imageUrl);
    }

    const publicadoBoolean =
      toBoolMaybe(publicado);

    if (publicadoBoolean !== undefined) {
      data.publicado =
        publicadoBoolean;
    }

    const adoptadoBoolean =
      toBoolMaybe(adoptado);

    if (adoptadoBoolean !== undefined) {
      data.adoptado =
        adoptadoBoolean;

      if (adoptadoBoolean) {
        data.estado = "adoptado";
        data.publicado = false;
      }
    }

    if (Object.keys(data).length === 0) {
      return res.status(400).json({
        message:
          "No se enviaron datos para actualizar.",
      });
    }

    const updated =
      await prisma.animal.update({
        where: {
          id,
        },

        data,

        include: {
          necesidades: true,
        },
      });

    return res.status(200).json(
      resolverImagen(updated)
    );
  } catch (error) {
    console.error(
      "Error actualizando animal:",
      error
    );

    return next(error);
  }
};

// ----------------------------------------------------
// Eliminar animal
// DELETE /api/admin/animales/:id
// ----------------------------------------------------

const deleteAnimal = async (req, res) => {
  try {
    const id = Number(req.params.id);

    const organizacionId =
      obtenerOrganizacionId(req);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        message: "ID inválido.",
      });
    }

    if (!organizacionId) {
      return res.status(403).json({
        message:
          "El usuario no está asociado a una organización.",
      });
    }

    const resultado =
      await prisma.animal.deleteMany({
        where: {
          id,
          organizacionId,
        },
      });

    if (resultado.count === 0) {
      return res.status(404).json({
        message:
          "Animal no encontrado o no pertenece a tu organización.",
      });
    }

    return res.status(204).send();
  } catch (error) {
    console.error(
      "Error eliminando animal:",
      error
    );

    return res.status(500).json({
      message:
        "No se pudo eliminar el animal.",
      error: error.message,
    });
  }
};

// ----------------------------------------------------
// Marcar animal como adoptado
// PATCH /api/admin/animales/:id/adoptar
// ----------------------------------------------------

const adoptarAnimal = async (req, res) => {
  try {
    const id = Number(req.params.id);

    const organizacionId =
      obtenerOrganizacionId(req);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        message: "ID inválido.",
      });
    }

    if (!organizacionId) {
      return res.status(403).json({
        message:
          "El usuario no está asociado a una organización.",
      });
    }

    const animalExistente =
      await prisma.animal.findFirst({
        where: {
          id,
          organizacionId,
        },
      });

    if (!animalExistente) {
      return res.status(404).json({
        message:
          "Animal no encontrado o no pertenece a tu organización.",
      });
    }

    const updated =
      await prisma.animal.update({
        where: {
          id,
        },

        data: {
          estado: "adoptado",
          adoptado: true,
          publicado: false,
        },

        include: {
          necesidades: true,
        },
      });

    return res.status(200).json(
      resolverImagen(updated)
    );
  } catch (error) {
    console.error(
      "Error marcando animal como adoptado:",
      error
    );

    return res.status(500).json({
      message:
        "No se pudo marcar el animal como adoptado.",
      error: error.message,
    });
  }
};


// ====================================================
// SOLICITUDES DE ADOPCIÓN
// ====================================================

// ----------------------------------------------------
// Crear solicitud pública
// POST /api/solicitudes
// ----------------------------------------------------

const crearSolicitudAdopcion = async (
  req,
  res
) => {
  try {
    const animalId = Number(
      req.body?.animalId
    );

    const nombreCompleto = String(
      req.body?.nombreCompleto || ""
    ).trim();

    const email = String(
      req.body?.email || ""
    )
      .trim()
      .toLowerCase();

    const telefono = String(
      req.body?.telefono || ""
    ).trim();

    const localidad = String(
      req.body?.localidad || ""
    ).trim();

    const vivienda = String(
      req.body?.vivienda || ""
    ).trim();

    const otrosAnimales = String(
      req.body?.otrosAnimales || ""
    ).trim();

    const motivo = String(
      req.body?.motivo || ""
    ).trim();

    const aceptaContacto =
      toBoolMaybe(
        req.body?.aceptaContacto
      );

    // Validar animal
    if (
      !Number.isInteger(animalId) ||
      animalId <= 0
    ) {
      return res.status(400).json({
        message:
          "El animal seleccionado no es válido.",
      });
    }

    // Validar campos
    if (
      !nombreCompleto ||
      !email ||
      !telefono ||
      !localidad ||
      !vivienda ||
      !motivo
    ) {
      return res.status(400).json({
        message:
          "Completá todos los campos obligatorios.",
      });
    }

    if (aceptaContacto !== true) {
      return res.status(400).json({
        message:
          "Debés aceptar ser contactado para enviar la solicitud.",
      });
    }

    // Buscar animal
    const animal =
      await prisma.animal.findUnique({
        where: {
          id: animalId,
        },

        select: {
          id: true,
          nombre: true,
          tipo: true,
          estado: true,
          publicado: true,
          adoptado: true,
          organizacionId: true,
        },
      });

    if (!animal) {
      return res.status(404).json({
        message:
          "El animal seleccionado no existe.",
      });
    }

    if (!animal.organizacionId) {
      return res.status(409).json({
        message:
          "El animal no tiene una organización responsable asociada.",
      });
    }

    if (
      animal.adoptado ||
      animal.estado === "adoptado" ||
      !animal.publicado
    ) {
      return res.status(409).json({
        message:
          "Este animal ya no se encuentra disponible para adopción.",
      });
    }

    if (
      animal.estado !== "disponible"
    ) {
      return res.status(409).json({
        message:
          "Este animal no está disponible para adopción en este momento.",
      });
    }

    // Evitar solicitudes repetidas
    // del mismo email para el mismo animal
    const solicitudExistente =
      await prisma.solicitudAdopcion.findFirst({
        where: {
          animalId,
          email,

          estado: {
            in: ESTADOS_SOLICITUD_ABIERTA,
          },
        },
      });

    if (solicitudExistente) {
      return res.status(409).json({
        message:
          "Ya existe una solicitud activa con este correo para este animal.",
      });
    }

    // Crear solicitud
    const solicitud =
      await prisma.solicitudAdopcion.create({
        data: {
          nombreCompleto,
          email,
          telefono,
          localidad,
          vivienda,

          otrosAnimales:
            otrosAnimales || null,

          motivo,
          aceptaContacto: true,

          estado: "pendiente",

          animalId:
            animal.id,

          organizacionId:
            animal.organizacionId,
        },

        include: {
          animal: {
            select: {
              id: true,
              nombre: true,
              tipo: true,
              imageUrl: true,
              imagen: true,
            },
          },

          organizacion: {
            select: {
              id: true,
              nombre: true,
            },
          },
        },
      });

    return res.status(201).json({
      message:
        "La solicitud de adopción fue enviada correctamente.",

      solicitud,
    });
  } catch (error) {
    console.error(
      "Error creando solicitud de adopción:",
      error
    );

    return res.status(500).json({
      message:
        "No se pudo enviar la solicitud de adopción.",
      error: error.message,
    });
  }
};

// ----------------------------------------------------
// Obtener solicitudes de mi organización
// GET /api/admin/solicitudes
// ----------------------------------------------------

const getMySolicitudes = async (
  req,
  res
) => {
  try {
    const organizacionId =
      obtenerOrganizacionId(req);

    if (!organizacionId) {
      return res.status(403).json({
        message:
          "El usuario no está asociado a una organización.",
      });
    }

    const page =
      toInt(req.query.page, 1);

    const pageSize = Math.min(
      toInt(
        req.query.pageSize,
        20
      ),
      100
    );

    const estado = req.query.estado
      ? String(
          req.query.estado
        ).trim()
      : undefined;

    if (
      estado &&
      !ESTADOS_SOLICITUD.has(estado)
    ) {
      return res.status(400).json({
        message:
          "El estado indicado no es válido.",
      });
    }

    const where = {
      organizacionId,

      ...(estado
        ? {
            estado,
          }
        : {}),
    };

    const skip =
      (page - 1) * pageSize;

    const [items, total] =
      await Promise.all([
        prisma.solicitudAdopcion.findMany({
          where,

          include: {
            animal: {
              select: {
                id: true,
                nombre: true,
                tipo: true,
                estado: true,
                imageUrl: true,
                imagen: true,
              },
            },
          },

          orderBy: {
            fechaCreacion: "desc",
          },

          skip,
          take: pageSize,
        }),

        prisma.solicitudAdopcion.count({
          where,
        }),
      ]);

    return res.status(200).json({
      page,
      pageSize,
      total,

      totalPages:
        total > 0
          ? Math.ceil(
              total / pageSize
            )
          : 0,

      items,
    });
  } catch (error) {
    console.error(
      "Error obteniendo solicitudes:",
      error
    );

    return res.status(500).json({
      message:
        "No se pudieron obtener las solicitudes.",
      error: error.message,
    });
  }
};

// ----------------------------------------------------
// Obtener detalle de una solicitud
// GET /api/admin/solicitudes/:id
// ----------------------------------------------------

const getMySolicitudById = async (
  req,
  res
) => {
  try {
    const id = Number(
      req.params.id
    );

    const organizacionId =
      obtenerOrganizacionId(req);

    if (
      !Number.isInteger(id) ||
      id <= 0
    ) {
      return res.status(400).json({
        message:
          "ID de solicitud inválido.",
      });
    }

    if (!organizacionId) {
      return res.status(403).json({
        message:
          "El usuario no está asociado a una organización.",
      });
    }

    const solicitud =
      await prisma.solicitudAdopcion.findFirst({
        where: {
          id,
          organizacionId,
        },

        include: {
          animal: {
            select: {
              id: true,
              nombre: true,
              tipo: true,
              sexo: true,
              edad: true,
              tamanio: true,
              estado: true,
              imageUrl: true,
              imagen: true,
            },
          },

          organizacion: {
            select: {
              id: true,
              nombre: true,
            },
          },
        },
      });

    if (!solicitud) {
      return res.status(404).json({
        message:
          "Solicitud no encontrada o no pertenece a tu organización.",
      });
    }

    return res
      .status(200)
      .json(solicitud);
  } catch (error) {
    console.error(
      "Error obteniendo solicitud:",
      error
    );

    return res.status(500).json({
      message:
        "No se pudo obtener la solicitud.",
      error: error.message,
    });
  }
};

// ----------------------------------------------------
// Cambiar estado de solicitud
// PATCH /api/admin/solicitudes/:id/estado
// ----------------------------------------------------

const updateSolicitudEstado = async (
  req,
  res
) => {
  try {
    const id = Number(
      req.params.id
    );

    const organizacionId =
      obtenerOrganizacionId(req);

    const estado = String(
      req.body?.estado || ""
    ).trim();

    const observaciones =
      limpiarTextoOpcional(
        req.body?.observaciones
      );

    if (
      !Number.isInteger(id) ||
      id <= 0
    ) {
      return res.status(400).json({
        message:
          "ID de solicitud inválido.",
      });
    }

    if (!organizacionId) {
      return res.status(403).json({
        message:
          "El usuario no está asociado a una organización.",
      });
    }
if (!ESTADOS_SOLICITUD.has(estado)) {
  return res.status(400).json({
    message: "El estado indicado no es válido.",
    estadoRecibido: estado,
    estadosValidos: [...ESTADOS_SOLICITUD],
    bodyRecibido: req.body,
  });
}

    /*
      La adopción concreta se realiza
      por otra acción porque también
      debemos actualizar el animal.
    */
    if (
      estado ===
      "adopcion_concretada"
    ) {
      return res.status(400).json({
        message:
          "Para concretar una adopción utilizá la acción correspondiente.",
      });
    }

    const solicitudExistente =
      await prisma.solicitudAdopcion.findFirst({
        where: {
          id,
          organizacionId,
        },
      });

    if (!solicitudExistente) {
      return res.status(404).json({
        message:
          "Solicitud no encontrada o no pertenece a tu organización.",
      });
    }

    const data = {
      estado,

      fechaResolucion:
        estado === "rechazada"
          ? new Date()
          : null,
    };

    if (
      observaciones !== undefined
    ) {
      data.observaciones =
        observaciones;
    }

    const solicitud =
      await prisma.solicitudAdopcion.update({
        where: {
          id,
        },

        data,

        include: {
          animal: {
            select: {
              id: true,
              nombre: true,
              estado: true,
            },
          },
        },
      });

    return res.status(200).json({
      message:
        "La solicitud fue actualizada correctamente.",

      solicitud,
    });
  } catch (error) {
    console.error(
      "Error actualizando solicitud:",
      error
    );

    return res.status(500).json({
      message:
        "No se pudo actualizar la solicitud.",
      error: error.message,
    });
  }
};

// ----------------------------------------------------
// Concretar adopción
// PATCH /api/admin/solicitudes/:id/concretar
// ----------------------------------------------------
// ----------------------------------------------------
// Estados de solicitudes de adopción
// ----------------------------------------------------

const ESTADOS_SOLICITUD = new Set([
  "pendiente",
  "aprobada",
  "rechazada",
  "adopcion_concretada",
]);

const ESTADOS_SOLICITUD_ABIERTA = [
  "pendiente",
  "aprobada",
];
// ----------------------------------------------------
// Concretar adopción
// PATCH /api/admin/solicitudes/:id/concretar
// ----------------------------------------------------

const concretarSolicitudAdopcion = async (req, res) => {
  try {
    const id = Number(req.params.id);

    const organizacionId =
      obtenerOrganizacionId(req);

    // Validar ID
    if (
      !Number.isInteger(id) ||
      id <= 0
    ) {
      return res.status(400).json({
        message:
          "ID de solicitud inválido.",
      });
    }

    // Validar organización del usuario
    if (!organizacionId) {
      return res.status(403).json({
        message:
          "El usuario no está asociado a una organización.",
      });
    }

    // Buscar solicitud
    const solicitud =
      await prisma.solicitudAdopcion.findFirst({
        where: {
          id,
          organizacionId,
        },

        include: {
          animal: true,
        },
      });

    // Solicitud inexistente
    if (!solicitud) {
      return res.status(404).json({
        message:
          "Solicitud no encontrada o no pertenece a tu organización.",
      });
    }

    // No permitir concretar una solicitud rechazada
    if (solicitud.estado === "rechazada") {
      return res.status(409).json({
        message:
          "Una solicitud rechazada no puede concretarse.",
      });
    }

    // Evitar concretarla dos veces
    if (
      solicitud.estado ===
      "adopcion_concretada"
    ) {
      return res.status(409).json({
        message:
          "Esta adopción ya fue concretada.",
      });
    }

    // Verificar que tenga animal asociado
    if (!solicitud.animal) {
      return res.status(404).json({
        message:
          "La solicitud no tiene un animal asociado.",
      });
    }

    // Verificar que el animal siga disponible
    if (
      solicitud.animal.adoptado === true ||
      solicitud.animal.estado === "adoptado"
    ) {
      return res.status(409).json({
        message:
          "El animal ya se encuentra adoptado.",
      });
    }

    /*
      Al concretar una adopción:

      1. La solicitud seleccionada pasa
         a "adopcion_concretada".

      2. El animal pasa a "adoptado".

      3. El animal deja de mostrarse
         en la página pública.

      4. Las demás solicitudes pendientes
         para el mismo animal se rechazan.
    */

    const resultado =
      await prisma.$transaction(
        async (tx) => {
          const ahora = new Date();

          // 1. Actualizar solicitud seleccionada
          const solicitudActualizada =
            await tx.solicitudAdopcion.update({
              where: {
                id: solicitud.id,
              },

              data: {
                estado:
                  "adopcion_concretada",

                fechaResolucion:
                  ahora,
              },
            });

          // 2 y 3. Actualizar animal
          const animalActualizado =
            await tx.animal.update({
              where: {
                id: solicitud.animalId,
              },

              data: {
                estado: "adoptado",
                adoptado: true,
                publicado: false,
              },
            });

          // 4. Rechazar otras solicitudes pendientes
          await tx.solicitudAdopcion.updateMany({
            where: {
              animalId:
                solicitud.animalId,

              id: {
                not: solicitud.id,
              },

              estado: {
                in:
                  ESTADOS_SOLICITUD_ABIERTA,
              },
            },

            data: {
              estado: "rechazada",
              fechaResolucion: ahora,
            },
          });

          return {
            solicitud:
              solicitudActualizada,

            animal:
              resolverImagen(
                animalActualizado
              ),
          };
        }
      );

    return res.status(200).json({
      message:
        "La adopción fue concretada correctamente.",

      ...resultado,
    });
  } catch (error) {
    console.error(
      "Error concretando adopción:",
      error
    );

    return res.status(500).json({
      message:
        "No se pudo concretar la adopción.",

      error: error.message,
    });
  }
};

// ----------------------------------------------------
// Exportaciones
// ----------------------------------------------------

module.exports = {
  // Animales
  getAllAnimals,
  getAnimalById,
  getMyAnimals,
  getMyAnimalById,
  createAnimal,
  updateAnimal,
  deleteAnimal,
  adoptarAnimal,

  // Solicitudes de adopción
  crearSolicitudAdopcion,
  getMySolicitudes,
  getMySolicitudById,
  updateSolicitudEstado,
  concretarSolicitudAdopcion,
};