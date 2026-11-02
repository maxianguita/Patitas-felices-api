const express = require('express');
const prisma = require('../prismaClient');
const {
  auth,
  requireRole
} = require('../middleware/auth');
const {
  hashToken,
  createTracking,
  trackingUrl,
  escapeHtml
} = require('../service/security');
const {
  sendLink
} = require('../service/transactionalEmail');
const rateLimit = require('../middleware/rateLimit');
const router = express.Router();
const publicOrganization = {
  id: true,
  nombre: true,
  descripcion: true,
  localidad: true,
  provincia: true,
  logo: true,
  telefono: true,
  email: true,
  instagram: true,
  facebook: true,
  verificada: true
};
const activeAnimal = {
  publicado: true,
  adoptado: false,
  organizacion: {
    is: {
      estado: 'activa'
    }
  }
};
router.get('/organizaciones', async (_req, res) => {
  const organizations = await prisma.organizacion.findMany({
    where: {
      estado: 'activa'
    },
    select: {
      ...publicOrganization,
      mostrarUbicacion: true,
      latitud: true,
      longitud: true,
      animales: {
        where: {
          publicado: true,
          adoptado: false
        },
        select: {
          tipo: true
        }
      }
    },
    orderBy: {
      nombre: 'asc'
    }
  });
  res.json(organizations.map(({
    animales,
    latitud,
    longitud,
    mostrarUbicacion,
    ...org
  }) => ({
    ...org,
    ...(mostrarUbicacion && latitud !== null && longitud !== null ? {
      latitud,
      longitud
    } : {}),
    zona: org.localidad || '',
    direccion: [org.localidad, org.provincia].filter(Boolean).join(', '),
    perros: animales.filter(a => a.tipo === 'perro').length,
    gatos: animales.filter(a => a.tipo === 'gato').length
  })));
});
router.get('/organizaciones/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({
    message: 'Organización inválida.'
  });
  const org = await prisma.organizacion.findFirst({
    where: {
      id,
      estado: 'activa'
    },
    select: publicOrganization
  });
  if (!org) return res.status(404).json({
    message: 'Organización no encontrada.'
  });
  res.json(org);
});
router.get('/necesidades', async (_req, res) => {
  const items = await prisma.necesidad.findMany({
    where: {
      completada: false,
      animal: activeAnimal
    },
    include: {
      animal: {
        select: {
          id: true,
          nombre: true,
          imageUrl: true,
          imagen: true,
          localidad: true,
          organizacion: {
            select: publicOrganization
          }
        }
      }
    },
    take: 100,
    orderBy: {
      id: 'desc'
    }
  });
  res.json(items);
});
router.get('/historias', async (_req, res) => {
  res.json(await prisma.animal.findMany({
    where: {
      adoptado: true,
      historiaPublica: true,
      organizacion: {
        is: {
          estado: 'activa'
        }
      }
    },
    select: {
      id: true,
      nombre: true,
      imageUrl: true,
      imagen: true,
      historiaAdopcion: true,
      localidad: true,
      organizacion: {
        select: publicOrganization
      }
    },
    orderBy: {
      fechaActualizacion: 'desc'
    },
    take: 100
  }));
});
router.get('/seguimiento/:token', rateLimit({
  max: 120
}), async (req, res) => {
  res.set({
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
    'X-Robots-Tag': 'noindex, nofollow'
  });
  if (!/^[a-f0-9]{64}$/.test(req.params.token)) return res.status(404).json({
    message: 'El enlace no es válido o venció.'
  });
  const request = await prisma.solicitudAdopcion.findFirst({
    where: {
      seguimientoTokenHash: hashToken(req.params.token),
      seguimientoExpira: {
        gt: new Date()
      }
    },
    select: {
      estado: true,
      fechaCreacion: true,
      fechaActualizacion: true,
      fechaResolucion: true,
      animal: {
        select: {
          id: true,
          nombre: true,
          imageUrl: true,
          imagen: true
        }
      },
      organizacion: {
        select: {
          nombre: true,
          email: true,
          telefono: true
        }
      }
    }
  });
  if (!request) return res.status(404).json({
    message: 'El enlace no es válido o venció. Pedile uno nuevo a la organización.'
  });
  res.json(request);
});
router.post('/admin/solicitudes/:id/seguimiento', auth, rateLimit(), async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({
    message: 'Solicitud inválida.'
  });
  const request = await prisma.solicitudAdopcion.findFirst({
    where: {
      id,
      organizacionId: req.user.organizacionId || -1
    }
  });
  if (!request) return res.status(404).json({
    message: 'Solicitud no encontrada.'
  });
  const token = createTracking();
  await prisma.solicitudAdopcion.update({
    where: {
      id
    },
    data: {
      seguimientoTokenHash: token.seguimientoTokenHash,
      seguimientoExpira: token.seguimientoExpira
    }
  });
  try {
    await sendLink({
      to: request.email,
      subject: 'Seguimiento de tu solicitud de adopción',
      message: 'Consultá el estado de tu solicitud. El enlace es válido por 180 días.',
      url: trackingUrl(token.token),
      label: 'Ver mi solicitud'
    });
    res.json({
      message: 'Enlace enviado al correo del solicitante.'
    });
  } catch {
    res.status(502).json({
      message: 'No se pudo entregar el correo. Intentá nuevamente.'
    });
  }
});
router.get('/admin/organizaciones', auth, requireRole('superadmin'), async (_req, res) => res.json(await prisma.organizacion.findMany({
  orderBy: {
    fechaCreacion: 'desc'
  },
  select: {
    ...publicOrganization,
    estado: true
  }
})));
router.patch('/admin/organizaciones/:id', auth, requireRole('superadmin'), async (req, res) => {
  const id = Number(req.params.id),
    estado = req.body.estado;
  if (!Number.isSafeInteger(id) || id < 1 || !['activa', 'pendiente', 'suspendida'].includes(estado) || typeof req.body.verificada !== 'boolean') return res.status(400).json({
    message: 'Datos inválidos.'
  });
  res.json(await prisma.organizacion.update({
    where: {
      id
    },
    data: {
      estado,
      verificada: estado === 'activa' && req.body.verificada
    },
    select: {
      id: true,
      estado: true,
      verificada: true
    }
  }));
});
router.get('/admin/organizacion', auth, async (req, res) => {
  if (!req.user.organizacionId) return res.status(403).json({
    message: 'No tenés una organización asignada.'
  });
  res.json(await prisma.organizacion.findUnique({
    where: {
      id: req.user.organizacionId
    },
    select: {
      ...publicOrganization,
      latitud: true,
      longitud: true,
      mostrarUbicacion: true
    }
  }));
});
router.patch('/admin/organizacion', auth, async (req, res) => {
  if (!req.user.organizacionId) return res.status(403).json({
    message: 'No tenés una organización asignada.'
  });
  const data = {};
  for (const key of ['descripcion', 'telefono', 'localidad', 'provincia']) if (req.body[key] !== undefined) data[key] = String(req.body[key]).trim().slice(0, 2000) || null;
  for (const key of ['instagram', 'facebook']) if (req.body[key] !== undefined) {
    const url = String(req.body[key]).trim();
    if (url && !/^https:\/\//.test(url)) return res.status(400).json({
      message: 'Usá enlaces HTTPS.'
    });
    data[key] = url || null;
  }
  if (typeof req.body.mostrarUbicacion === 'boolean') data.mostrarUbicacion = req.body.mostrarUbicacion;
  for (const [key, limit] of [['latitud', 90], ['longitud', 180]]) if (req.body[key] !== undefined) {
    const n = req.body[key] === '' ? null : Number(req.body[key]);
    if (n !== null && (!Number.isFinite(n) || Math.abs(n) > limit)) return res.status(400).json({
      message: 'Coordenadas inválidas.'
    });
    data[key] = n;
  }
  res.json(await prisma.organizacion.update({
    where: {
      id: req.user.organizacionId
    },
    data,
    select: {
      ...publicOrganization,
      latitud: true,
      longitud: true,
      mostrarUbicacion: true
    }
  }));
});

// Needs are accountable records, never invented fundraising totals.
router.post('/admin/animales/:id/necesidades', auth, async (req, res) => {
  const animalId = Number(req.params.id);
  if (!Number.isSafeInteger(animalId) || animalId < 1) return res.status(400).json({
    message: 'Animal inválido.'
  });
  if (!(await prisma.animal.findFirst({
    where: {
      id: animalId,
      organizacionId: req.user.organizacionId || -1
    }
  }))) return res.status(404).json({
    message: 'Animal no encontrado.'
  });
  const descripcion = String(req.body.descripcion || '').trim().slice(0, 2000);
  const amount = req.body.montoNecesario === '' || req.body.montoNecesario == null ? null : Number(req.body.montoNecesario);
  if (!descripcion || amount !== null && (!Number.isSafeInteger(amount) || amount < 1 || amount > 2147483647)) return res.status(400).json({
    message: 'Completá una descripción y un monto válido, si corresponde.'
  });
  res.status(201).json(await prisma.necesidad.create({
    data: {
      animalId,
      descripcion,
      montoNecesario: amount
    }
  }));
});
router.patch('/admin/necesidades/:id', auth, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({
    message: 'Necesidad inválida.'
  });
  const n = await prisma.necesidad.findFirst({
    where: {
      id,
      animal: {
        organizacionId: req.user.organizacionId || -1
      }
    }
  });
  if (!n) return res.status(404).json({
    message: 'Necesidad no encontrada.'
  });
  if (typeof req.body.completada !== 'boolean') return res.status(400).json({
    message: 'Indicá si la necesidad fue cubierta.'
  });
  res.json(await prisma.necesidad.update({
    where: {
      id
    },
    data: {
      completada: req.body.completada
    }
  }));
});
module.exports = {
  router,
  publicOrganization
};
