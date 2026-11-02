const jwt = require('jsonwebtoken');
const prisma = require('../prismaClient');
const {
  jwtSecret
} = require('../service/security');
exports.auth = async (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return res.status(401).json({
    message: 'No autorizado.'
  });
  let payload;
  try {
    payload = jwt.verify(header.slice(7), jwtSecret(), {
      algorithms: ['HS256']
    });
  } catch {
    return res.status(401).json({
      message: 'Tu sesión venció. Volvé a ingresar.'
    });
  }
  try {
    const user = await prisma.usuario.findUnique({
      where: {
        id: payload.id
      },
      include: {
        organizacion: true
      }
    });
    if (!user?.activo || user.tokenVersion !== payload.version) return res.status(401).json({
      message: 'Volvé a iniciar sesión.'
    });
    if (user.organizacion && user.organizacion.estado !== 'activa') return res.status(403).json({
      message: 'La organización está pendiente de aprobación o suspendida.'
    });
    req.user = {
      id: user.id,
      email: user.email,
      rol: user.rol,
      organizacionId: user.organizacionId
    };
    next();
  } catch (error) {
    next(error);
  }
};
exports.requireRole = role => (req, res, next) => {
  if (req.user?.rol !== role) return res.status(403).json({
    message: 'No autorizado.'
  });
  next();
};
