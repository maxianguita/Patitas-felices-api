# Publicación de Patitas Felices

## Destinos confirmados

- Frontend existente: https://patitas-felices-frontend-ten.vercel.app
- Backend existente: https://patitas-felices-api.onrender.com
- Servicio Render: `srv-da48p02jobas73ahtmrg`.
- Rama de entrega: `feature/adopciones-completas`.

El plan concreto está en `deployment/production-plan.json`. Está preparado, no contratado. Cambiar el backend a Starter y crear base/disco requiere autorización de sus cargos recurrentes. No se deben cambiar los servicios de Gym Pass.

La base que figuraba en el backend devuelve 404 en Render. No se intentó reemplazarla con la base local del gimnasio ni copiar los datos de prueba de Patitas. Antes de inicializar una base nueva debe quedar confirmada la configuración propuesta.

## Orden de publicación

1. Crear la base PostgreSQL 17 de producción y el disco de fotos del plan aprobado. Conservar cualquier respaldo disponible de una instalación anterior.
2. Configurar el backend con `NODE_ENV=production`, un `JWT_SECRET` aleatorio nuevo, la `DATABASE_URL` interna de esa base, `FRONTEND_URL`, `PUBLIC_API_URL`, `UPLOAD_DIR=/var/data/patitas/uploads`, `TRUST_PROXY=1` y las variables privadas de correo. No reutilizar la contraseña compartida para el desarrollo local.
3. Build: `npm ci --include=dev && npm run build`. Pre-deploy: `npx prisma migrate deploy`. Start: `npm start`. Health check: `/healthz`. Una base existente no vacía debe inspeccionarse antes de baselinar migraciones; no ejecutar `migrate reset` ni `db push --force-reset`.
4. Crear el moderador `maxi.7anguita@gmail.com` con `npm run admin:create` y una contraseña nueva. Quitar `BOOTSTRAP_ADMIN_PASSWORD` después del alta.
5. Comprobar la API y sus permisos antes de promover el frontend. Vercel debe tener `VITE_API_URL=https://patitas-felices-api.onrender.com` en producción. El build rechaza una API local en ese entorno.
6. Publicar el frontend y verificar desde un navegador externo: login, alta/revisión de avisos, perdidos/encontrados, solicitud, seguimiento privado y recepción de correo.
7. Verificar conservación de una foto después de reiniciar el backend. Configurar la retención de respaldos de la base y controlar capacidad del disco.

## Respaldo manual

```powershell
# Con DATABASE_URL del entorno que se desea respaldar, sin imprimirla:
$env:PG_DUMP_PATH="C:\Program Files\PostgreSQL\17\bin\pg_dump.exe"
npm run backup:db
```

`BACKUP_ENV_FILE` permite indicar un archivo de entorno privado; `BACKUP_DIR` cambia el destino. La contraseña se pasa por el entorno del proceso y no por sus argumentos. El script verifica que `pg_restore --list` pueda leer el archivo y genera SHA-256. Esto valida el archivo, no reemplaza una prueba completa de restauración.

Los respaldos y archivos `.env*` están ignorados por Git. Los datos locales permanecen en la PC. Las credenciales de las herramientas se guardan fuera del repositorio y no se incluyen en ningún despliegue.
