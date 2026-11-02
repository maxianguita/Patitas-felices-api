require('dotenv').config();
const bcrypt = require('bcrypt');
const prisma = require('../prismaClient');
async function main() {
  const email = String(process.env.BOOTSTRAP_ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD || '';
  if (!email.includes('@') || password.length < 12) throw new Error('Configurá BOOTSTRAP_ADMIN_EMAIL y BOOTSTRAP_ADMIN_PASSWORD (12 caracteres como mínimo).');
  if (await prisma.usuario.findUnique({
    where: {
      email
    }
  })) throw new Error('El usuario ya existe. No se modificaron sus permisos ni su clave.');
  await prisma.usuario.create({
    data: {
      email,
      password: await bcrypt.hash(password, 12),
      rol: 'superadmin',
      nombre: 'Administración de Patitas',
      activo: true
    }
  });
  console.log('Administrador creado. Quitá BOOTSTRAP_ADMIN_PASSWORD del entorno.');
}
main().catch(e => {
  console.error(e.message);
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
