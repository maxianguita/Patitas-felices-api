require('dotenv').config({
  quiet: true
});
const path = require('node:path');
const prisma = require('../prismaClient');
const checks = [];
function check(name, ok, action) {
  checks.push({
    name,
    ok,
    action: ok ? 'Listo' : action
  });
}
function publicOrigin(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) && url.pathname === '/' && !url.username && !url.password && !url.search && !url.hash;
  } catch {
    return false;
  }
}
async function main() {
  check('Secreto de sesión', (process.env.JWT_SECRET || '').length >= 32, 'Generar JWT_SECRET aleatorio de 32 caracteres o más.');
  check('Frontend público', publicOrigin(process.env.FRONTEND_URL), 'Configurar FRONTEND_URL con el origen HTTPS real.');
  check('API pública', publicOrigin(process.env.PUBLIC_API_URL), 'Configurar PUBLIC_API_URL con el origen HTTPS real.');
  check('Correo', Boolean(process.env.EMAIL_USER && process.env.EMAIL_APP_PASSWORD), 'Configurar la cuenta de correo y su clave de aplicación. La entrega real se prueba por separado.');
  check('Directorio de fotos', Boolean(process.env.UPLOAD_DIR && path.isAbsolute(process.env.UPLOAD_DIR)), 'Configurar UPLOAD_DIR en un disco persistente del hosting.');
  try {
    await prisma.$queryRaw`SELECT 1`;
    check('Base conectada', true);
    const missing = await prisma.$queryRaw`SELECT migration_name FROM "_prisma_migrations" WHERE finished_at IS NULL AND rolled_back_at IS NULL`;
    const migrations = await prisma.$queryRaw`SELECT migration_name FROM "_prisma_migrations" WHERE finished_at IS NOT NULL`;
    check('Migraciones', missing.length === 0 && migrations.some(m => m.migration_name === '20261102020000_lost_pets'), 'Ejecutar npm run db:deploy y npm run db:generate.');
    check('Cuenta moderadora', (await prisma.usuario.count({
      where: {
        rol: 'superadmin',
        activo: true
      }
    })) > 0, 'Crear el moderador con npm run admin:create.');
  } catch {
    check('Base y migraciones', false, 'Revisar DATABASE_URL y ejecutar las migraciones antes de iniciar.');
  }
  for (const item of checks) console.log(`${item.ok ? 'OK' : 'PENDIENTE'} - ${item.name}: ${item.action}`);
  console.log('Este chequeo no verifica el montaje físico del disco, copias de seguridad ni entrega real de correo.');
  if (checks.some(item => !item.ok)) process.exitCode = 1;
}
main().catch(() => {
  console.error('No se pudo completar el chequeo.');
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
