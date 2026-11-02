const router = require('express').Router();
const fs = require('node:fs/promises');
const prisma = require('../prismaClient');
const upload = require('../uploads/uploadMiddleware');
const {
  auth,
  requireRole
} = require('../middleware/auth');
const rateLimit = require('../middleware/rateLimit');
const {
  createTracking,
  hashToken
} = require('../service/security');
const {
  sendLink
} = require('../service/transactionalEmail');
const {
  stripMetadata
} = require('../service/imagePrivacy');
const front = () => (process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/$/, '');
const publicFields = {
  id: true,
  categoria: true,
  nombreAnimal: true,
  color: true,
  tamanio: true,
  sexo: true,
  tipo: true,
  situacion: true,
  descripcion: true,
  localidad: true,
  zona: true,
  imagen: true,
  fechaAvistamiento: true,
  estadoCaso: true,
  fechaActualizacion: true,
  expiraPublicacion: true
};
const visible = () => ({
  estadoRevision: 'publicado',
  estadoCaso: {
    not: 'cerrado'
  },
  expiraPublicacion: {
    gt: new Date()
  }
});
const text = (value, max) => typeof value === 'string' && value.trim().length <= max ? value.trim() : '';
const validEmail = value => value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
const idValue = value => Number.isSafeInteger(Number(value)) && Number(value) > 0 ? Number(value) : -1;
async function owner(token) {
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  return prisma.avisoHallazgo.findFirst({
    where: {
      gestionTokenHash: hashToken(token),
      gestionExpira: {
        gt: new Date()
      }
    },
    select: {
      ...publicFields,
      estadoRevision: true,
      motivoModeracion: true,
      nombreContacto: true,
      emailContacto: true,
      telefonoContacto: true,
      mensajes: {
        select: {
          id: true,
          nombre: true,
          email: true,
          mensaje: true,
          fechaCreacion: true
        },
        orderBy: {
          fechaCreacion: 'desc'
        },
        take: 100
      }
    }
  });
}
function privateResponse(_req, res, next) {
  res.set({
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
    'X-Robots-Tag': 'noindex, nofollow'
  });
  next();
}
router.get('/avisos', async (req, res) => {
  const page = Math.min(100000, Math.max(1, Number.parseInt(req.query.page, 10) || 1)),
    pageSize = 12;
  const where = visible();
  if (['perdido', 'encontrado'].includes(req.query.categoria)) where.categoria = req.query.categoria;
  if (['perro', 'gato'].includes(req.query.tipo)) where.tipo = req.query.tipo;
  const localidad = text(req.query.localidad, 120);
  if (localidad) where.localidad = {
    contains: localidad,
    mode: 'insensitive'
  };
  const [items, total] = await Promise.all([prisma.avisoHallazgo.findMany({
    where,
    select: publicFields,
    orderBy: [{
      fechaCreacion: 'desc'
    }, {
      id: 'desc'
    }],
    skip: (page - 1) * pageSize,
    take: pageSize
  }), prisma.avisoHallazgo.count({
    where
  })]);
  res.json({
    items,
    total,
    page,
    totalPages: Math.ceil(total / pageSize)
  });
});
router.get('/avisos/gestion/:token', privateResponse, rateLimit({
  max: 120
}), async (req, res) => {
  const aviso = await owner(req.params.token);
  if (!aviso) return res.status(404).json({
    message: 'El enlace no es válido o venció.'
  });
  res.json(aviso);
});
router.patch('/avisos/gestion/:token', privateResponse, rateLimit({
  max: 20
}), async (req, res) => {
  if (!['reunido', 'rescatado', 'cerrado'].includes(req.body.estadoCaso)) return res.status(400).json({
    message: 'Elegí cómo se resolvió el aviso.'
  });
  const aviso = await owner(req.params.token);
  if (!aviso) return res.status(404).json({
    message: 'El enlace no es válido o venció.'
  });
  await prisma.avisoHallazgo.update({
    where: {
      id: aviso.id
    },
    data: {
      estadoCaso: req.body.estadoCaso
    }
  });
  res.json({
    message: 'Gracias por actualizar el caso.',
    estadoCaso: req.body.estadoCaso
  });
});
router.post('/avisos', rateLimit({
  max: 3,
  windowMs: 3600000
}), upload.fields([{
  name: 'imagen',
  maxCount: 1
}]), async (req, res, next) => {
  try {
    const body = req.body || {},
      file = req.files?.imagen?.[0];
    const descripcion = text(body.descripcion, 2000),
      localidad = text(body.localidad, 120),
      zona = text(body.zona, 160),
      nombreContacto = text(body.nombreContacto, 120),
      emailContacto = text(body.emailContacto, 254).toLowerCase(),
      telefonoContacto = text(body.telefonoContacto || '', 40);
    const categoria = body.categoria || 'encontrado';
    const nombreAnimal = text(body.nombreAnimal || '', 80),
      color = text(body.color || '', 100),
      tamanio = text(body.tamanio || '', 30),
      sexo = text(body.sexo || '', 30);
    const situacion = categoria === 'perdido' ? 'perdido' : body.situacion;
    if (!['perdido', 'encontrado'].includes(categoria) || categoria === 'perdido' && !nombreAnimal || tamanio && !['pequenio', 'mediano', 'grande'].includes(tamanio) || sexo && !['macho', 'hembra', 'desconocido'].includes(sexo)) return res.status(400).json({
      message: 'Revisá el tipo de aviso, nombre y características del animal.'
    });
    const date = new Date(body.fechaAvistamiento);
    if (body.website || !file || !['perro', 'gato'].includes(body.tipo) || !(categoria === 'perdido' ? situacion === 'perdido' : ['visto', 'en_resguardo'].includes(situacion)) || descripcion.length < 15 || !localidad || !zona || !nombreContacto || !validEmail(emailContacto) || body.aceptaContacto !== 'true' || body.aceptaPublicacion !== 'true' || !Number.isFinite(date.getTime()) || date.getTime() > Date.now() + 3600000 || date.getTime() < Date.now() - 90 * 86400000) {
      return res.status(400).json({
        message: 'Revisá la foto, fecha, zona, descripción y datos de contacto. Aceptá las condiciones para continuar.'
      });
    }
    const sanitized = stripMetadata(await fs.readFile(file.path), file.mimetype);
    await fs.writeFile(file.path, sanitized);
    const token = createTracking(),
      gestionUrl = front() + '/avisos/gestion/' + token.token;
    const aviso = await prisma.avisoHallazgo.create({
      data: {
        categoria,
        nombreAnimal: nombreAnimal || null,
        color: color || null,
        tamanio: tamanio || null,
        sexo: sexo || null,
        tipo: body.tipo,
        situacion,
        descripcion,
        localidad,
        zona,
        nombreContacto,
        emailContacto,
        telefonoContacto: telefonoContacto || null,
        aceptaContacto: true,
        imagen: '/uploads/' + file.filename,
        fechaAvistamiento: date,
        gestionTokenHash: token.seguimientoTokenHash,
        gestionExpira: token.seguimientoExpira,
        expiraPublicacion: new Date(Date.now() + 30 * 86400000)
      }
    });
    let correoEntregado = true;
    try {
      await sendLink({
        to: emailContacto,
        subject: categoria === 'perdido' ? 'Recibimos el aviso de tu mascota perdida' : 'Recibimos tu aviso de un animal encontrado',
        message: 'El aviso está pendiente de revisión. Guardá el enlace para consultar mensajes y cerrar el caso cuando se resuelva. No publicamos tus datos de contacto.',
        url: gestionUrl,
        label: 'Gestionar mi aviso'
      });
    } catch {
      correoEntregado = false;
      console.error('No se pudo entregar el enlace de gestión de un aviso.');
    }
    res.status(201).json({
      id: aviso.id,
      estadoRevision: aviso.estadoRevision,
      gestionUrl,
      correoEntregado
    });
  } catch (error) {
    if (!error.status && /JPEG|PNG|WEBP|Formato/.test(error.message)) error.status = 400;
    next(error);
  }
});
router.get('/avisos/:id', async (req, res) => {
  const aviso = await prisma.avisoHallazgo.findFirst({
    where: {
      id: idValue(req.params.id),
      ...visible()
    },
    select: publicFields
  });
  if (!aviso) return res.status(404).json({
    message: 'El aviso no está disponible: puede estar en revisión, retirado o vencido.'
  });
  res.json(aviso);
});
router.post('/avisos/:id/contacto', rateLimit({
  max: 5,
  windowMs: 3600000
}), async (req, res) => {
  const nombre = text(req.body.nombre, 120),
    email = text(req.body.email, 254).toLowerCase(),
    mensaje = text(req.body.mensaje, 2000);
  if (req.body.website || !nombre || !validEmail(email) || mensaje.length < 10 || req.body.aceptaContacto !== true) return res.status(400).json({
    message: 'Completá tu nombre, correo y mensaje, y aceptá compartirlos con quien publicó.'
  });
  const aviso = await prisma.avisoHallazgo.findFirst({
    where: {
      id: idValue(req.params.id),
      ...visible(),
      estadoCaso: 'abierto'
    },
    select: {
      id: true,
      emailContacto: true
    }
  });
  if (!aviso) return res.status(404).json({
    message: 'El aviso ya no recibe mensajes.'
  });
  const created = await prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM "AvisoHallazgo" WHERE id = ${aviso.id} FOR UPDATE`;
    const current = await tx.avisoHallazgo.findFirst({
      where: {
        id: aviso.id,
        ...visible(),
        estadoCaso: 'abierto'
      }
    });
    if (!current) return false;
    const count = await tx.mensajeHallazgo.count({
      where: {
        avisoId: aviso.id,
        fechaCreacion: {
          gt: new Date(Date.now() - 86400000)
        }
      }
    });
    if (count >= 50) return false;
    await tx.mensajeHallazgo.create({
      data: {
        avisoId: aviso.id,
        nombre,
        email,
        mensaje
      }
    });
    return true;
  });
  if (!created) return res.status(409).json({
    message: 'El aviso ya no puede recibir mensajes. Intentá más tarde.'
  });
  try {
    await sendLink({
      to: aviso.emailContacto,
      subject: 'Hay un mensaje sobre tu aviso de un animal encontrado',
      message: 'Alguien quiere ayudar. Consultá el mensaje desde el enlace privado de gestión que recibiste al crear el aviso.',
      url: front() + '/avisos/' + aviso.id,
      label: 'Ver el aviso público',
      privateLink: false
    });
  } catch {
    console.error('No se pudo enviar la notificación de un aviso; el mensaje quedó guardado.');
  }
  res.status(201).json({
    message: 'Tu mensaje quedó guardado para quien publicó el aviso. Tus datos no aparecen públicamente.'
  });
});
router.get('/admin/avisos', auth, requireRole('superadmin'), async (req, res) => {
  const estado = ['pendiente', 'publicado', 'rechazado'].includes(req.query.estado) ? req.query.estado : 'pendiente';
  res.json(await prisma.avisoHallazgo.findMany({
    where: {
      estadoRevision: estado,
      expiraPublicacion: {
        gt: new Date()
      }
    },
    select: {
      ...publicFields,
      nombreContacto: true,
      emailContacto: true,
      telefonoContacto: true,
      estadoRevision: true,
      motivoModeracion: true
    },
    orderBy: {
      fechaCreacion: 'asc'
    },
    take: 100
  }));
});
router.patch('/admin/avisos/:id', auth, requireRole('superadmin'), async (req, res) => {
  const estadoRevision = req.body.estadoRevision;
  if (!['publicado', 'rechazado'].includes(estadoRevision)) return res.status(400).json({
    message: 'Elegí aprobar o rechazar.'
  });
  const data = {
    estadoRevision,
    moderadorId: req.user.id,
    moderadoEn: new Date(),
    motivoModeracion: text(req.body.motivoModeracion || '', 500) || null
  };
  for (const [key, max] of [['descripcion', 2000], ['zona', 160], ['localidad', 120], ['nombreAnimal', 80]]) if (req.body[key] !== undefined) {
    data[key] = text(req.body[key], max);
    if (!data[key]) return res.status(400).json({
      message: 'Revisá el texto y la zona pública.'
    });
  }
  // Lock the row so withdrawal and approval cannot race past each other.
  const result = await prisma.$transaction(async tx => {
    const id = idValue(req.params.id);
    await tx.$queryRaw`SELECT id FROM "AvisoHallazgo" WHERE id = ${id} FOR UPDATE`;
    const current = await tx.avisoHallazgo.findFirst({
      where: {
        id,
        expiraPublicacion: {
          gt: new Date()
        }
      }
    });
    if (!current) return null;
    if (estadoRevision === 'publicado' && current.estadoCaso !== 'abierto') return false;
    return tx.avisoHallazgo.update({
      where: {
        id
      },
      data,
      select: {
        id: true,
        estadoRevision: true
      }
    });
  });
  if (result === null) return res.status(404).json({
    message: 'Aviso no encontrado o vencido.'
  });
  if (result === false) return res.status(409).json({
    message: 'La persona ya cerró este aviso.'
  });
  res.json(result);
});
module.exports = {
  router,
  publicFields,
  visible
};
