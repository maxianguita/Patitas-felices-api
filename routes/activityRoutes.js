const router = require('express').Router();
const prisma = require('../prismaClient');
const {
  hashToken
} = require('../service/security');
const rateLimit = require('../middleware/rateLimit');

// Possession of each private link authorizes only that one record.
// Never list requests by a public email address or public numeric ID.
router.post('/mi-actividad', rateLimit({
  max: 90
}), async (req, res) => {
  res.set({
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
    'X-Robots-Tag': 'noindex, nofollow'
  });
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) return res.status(400).json({
    message: 'La lista de accesos privados no es válida.'
  });
  const avisos = req.body.avisos ?? [],
    solicitudes = req.body.solicitudes ?? [];
  if (!Array.isArray(avisos) || !Array.isArray(solicitudes) || avisos.length + solicitudes.length > 50 || [...avisos, ...solicitudes].some(token => typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token))) {
    return res.status(400).json({
      message: 'La lista de accesos privados no es válida.'
    });
  }
  const now = new Date(),
    noticeHashes = avisos.map(hashToken),
    requestHashes = solicitudes.map(hashToken);
  const [notices, requests] = await Promise.all([noticeHashes.length ? prisma.avisoHallazgo.findMany({
    where: {
      gestionTokenHash: {
        in: noticeHashes
      },
      gestionExpira: {
        gt: now
      }
    },
    select: {
      id: true,
      categoria: true,
      nombreAnimal: true,
      tipo: true,
      localidad: true,
      imagen: true,
      estadoRevision: true,
      estadoCaso: true,
      motivoModeracion: true,
      expiraPublicacion: true,
      fechaActualizacion: true,
      gestionTokenHash: true,
      _count: {
        select: {
          mensajes: true
        }
      }
    }
  }) : [], requestHashes.length ? prisma.solicitudAdopcion.findMany({
    where: {
      seguimientoTokenHash: {
        in: requestHashes
      },
      seguimientoExpira: {
        gt: now
      }
    },
    select: {
      id: true,
      estado: true,
      fechaCreacion: true,
      fechaActualizacion: true,
      seguimientoTokenHash: true,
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
          nombre: true
        }
      }
    }
  }) : []]);
  res.json({
    avisos: notices.map(({
      gestionTokenHash,
      _count,
      ...notice
    }) => ({
      ...notice,
      indice: noticeHashes.indexOf(gestionTokenHash),
      mensajes: _count.mensajes
    })),
    solicitudes: requests.map(({
      seguimientoTokenHash,
      ...request
    }) => ({
      ...request,
      indice: requestHashes.indexOf(seguimientoTokenHash)
    }))
  });
});
module.exports = router;
