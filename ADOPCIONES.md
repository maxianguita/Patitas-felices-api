# Mejoras de adopciones

Trabajo local en `feature/adopciones-completas`, conservando los cambios anteriores. No se publicó ni se hizo push.

## Versión local preparada en esta PC

El servidor anterior del puerto 5000 pertenece a otro proceso que Windows no permitió reiniciar. Se dejó una instancia nueva en `http://localhost:5001` y el frontend en `http://localhost:5178`. Los otros proyectos y procesos permanecen abiertos.

Para volver a levantarlos:

```powershell
# Desde patitas-glew-api:
npm run start:local
# Desde patitas-glew, en otra terminal:
npm run dev:local
```

Los puertos se configuraron en archivos `.env.local` ignorados por Git. En una copia nueva, crear `.env.local` del backend con `PORT=5001`, `FRONTEND_URL=http://localhost:5178` y `PUBLIC_API_URL=http://localhost:5001`, y el del frontend con `VITE_API_URL=http://localhost:5001` y `VITE_IMAGES_BASE=http://localhost:5001`. La conexión y los secretos del backend siguen en `.env`.

## Preparar el servidor

```powershell
npm install
npm run db:generate
npm run db:deploy
npm start
```

La migración agrega columnas sin borrar animales, organizaciones ni solicitudes. Se aplicó a la base local `patitasglew`. En otro entorno se debe ejecutar `db:deploy` antes de iniciar el nuevo código.

Variables necesarias (cargar valores privados en el entorno, nunca en Git):

```dotenv
DATABASE_URL=postgresql://USUARIO:CLAVE@HOST:5432/BASE
JWT_SECRET=SECRETO_ALEATORIO_DE_AL_MENOS_32_CARACTERES
FRONTEND_URL=http://localhost:5173
PUBLIC_API_URL=http://localhost:5000
PORT=5000
EMAIL_USER=CUENTA_DEL_PROYECTO
EMAIL_APP_PASSWORD=CLAVE_DE_APLICACION
```

`FRONTEND_URL` es un único origen, sin una ruta adicional. En producción usar la URL pública del front y del backend. `PUBLIC_API_URL` se usa para las fotos de las vistas previas al compartir. Se reemplazó el secreto local débil: las sesiones locales anteriores requieren volver a iniciar sesión. El código no admite un secreto de desarrollo implícito.

Para un proxy conocido que sobrescribe los encabezados de origen, configurar `TRUST_PROXY=1`. El limitador es por IP y proceso; antes de escalar a varias instancias debe usar un almacén compartido.

## Administrar organizaciones

El endpoint público `/auth/seed-admin` fue eliminado. Crear un moderador desde una terminal del servidor con variables temporales:

```powershell
$env:BOOTSTRAP_ADMIN_EMAIL="CORREO_DEL_MODERADOR"
$env:BOOTSTRAP_ADMIN_PASSWORD="CLAVE_PRIVADA_DE_12_O_MAS_CARACTERES"
npm run admin:create
Remove-Item Env:BOOTSTRAP_ADMIN_PASSWORD
```

El script crea un usuario `superadmin`; no cambia permisos ni claves de usuarios existentes. Por indicación del responsable, la cuenta local `maxi.7anguita@gmail.com`, que ya existía, se habilitó como superadministradora conservando su contraseña y organización. Debe volver a iniciar sesión para usar el nuevo rol. Si se usaron variables persistentes de bootstrap, también hay que quitarlas de la configuración después del alta.

Las organizaciones nuevas quedan pendientes. Un moderador inicia sesión y entra en `/admin/comunidad` para aprobar, verificar o suspender. Las organizaciones activas existentes conservan acceso, pero no reciben automáticamente una insignia de verificación.

Cada organización puede editar su perfil en `/admin/comunidad`. Las coordenadas solo se muestran con autorización explícita. No publicar domicilios de hogares de tránsito. Las personas pueden ofrecer tránsito, transporte y voluntariado contactando a cada organización; no se agregó un padrón público de voluntarios.

## Animales y solicitudes

- El alta y la edición incluyen localidad, edad en meses, tamaño, personalidad, salud, requisitos y convivencia evaluada. “Sin evaluar” no equivale a compatible.
- Una foto principal y hasta seis fotos adicionales de 5 MB. JPEG, PNG y WEBP; se comprueban las firmas y se generan nombres independientes del original. Video mediante enlace HTTPS de YouTube o Vimeo.
- Los filtros se aplican en el backend y los resultados se paginan. Los animales anteriores sin datos de edad o convivencia no aparecen en esos filtros hasta completar su ficha.
- Los favoritos se guardan en el navegador, sin registro. No generan alertas ni se sincronizan entre dispositivos.
- Al enviar una solicitud se muestra un enlace privado, también incluido en el correo de recepción. Solo su hash se almacena en la base. Vence a los 180 días y el seguimiento no expone nombre, teléfono, email ni observaciones internas del solicitante.
- En el detalle administrativo se pueden marcar contacto y encuentro, o reenviar un enlace al correo registrado. Reenviar invalida el enlace anterior. Las solicitudes anteriores obtienen seguimiento mediante esta acción.
- Confirmar una adopción bloquea operaciones concurrentes sobre el animal; solo una solicitud puede ganar. Las demás solicitudes abiertas quedan rechazadas.
- Las historias de animales adoptados solo aparecen si la organización autoriza su publicación. Revisar que las fotos y los textos no incluyan datos privados del adoptante.
- Las necesidades se gestionan desde la edición del animal. Los montos publicados son objetivos informados, no una recaudación verificada. No se agregó un sistema de pagos ni contabilidad de donaciones.

## Archivos en producción

`UPLOAD_DIR` permite almacenar imágenes en un directorio persistente. Debe montarse un disco persistente o adaptar el almacenamiento a un servicio de imágenes antes de publicar. El sistema de archivos temporal de un hosting no garantiza conservar fotos entre despliegues. Los archivos quitados de una galería se desvinculan; no se eliminan físicamente de forma automática.

Los enlaces para compartir pasan por `/compartir/animales/:id`, que entrega metadatos específicos para redes y redirige a la ficha. El cartel PNG incluye QR y foto cuando su origen permite exportarla; si no, informa que se generó sin foto. Los QR locales solo sirven en equipos que pueden acceder a ese servidor; para difusión pública usar las URLs de producción.

## Verificación

```powershell
npm test
# Opcional, Chrome instalado y el frontend al lado de este proyecto:
$env:RUN_BROWSER_TESTS="1"
npm test
```

Las pruebas crean y eliminan únicamente un esquema PostgreSQL con prefijo `patitas_test_`, dentro de `TEST_DATABASE_URL` o de la base local configurada. Requieren permisos para crear esquemas. Los correos se simulan; no se prueba entrega real a Gmail. No deben ejecutarse contra una base de producción. Las capturas del navegador se guardan en `patitas-glew/artifacts/`.

Para el front: `npm run lint` y `npm run build -- --configLoader runner`.

## Animales encontrados desde el celular

`/avisos/nuevo` permite sacar una foto o elegirla de la galería, informar perro/gato, fecha, localidad, una zona pública y si la persona lo vio en la calle o lo tiene resguardado. No crea automáticamente un animal en adopción. Hay un acceso visible desde Inicio y la sección Encontrados.

Las fotos se reducen en el navegador. El servidor también elimina EXIF/XMP y metadatos de texto de JPEG/PNG/WEBP antes de guardarlas para evitar publicar coordenadas incluidas por la cámara. Esto no borra información visible en la propia foto: el moderador debe revisar rostros, patentes, números de puerta y otros datos personales.

Los avisos quedan pendientes hasta que un superadministrador los aprueba en `/admin/avisos`. Puede corregir el texto y la zona antes de publicarlos o retirarlos posteriormente. Las fotos no apropiadas se rechazan; no se retocan desde el panel. La lista pública nunca incluye el nombre, email ni teléfono de quien publicó. No se almacena una coordenada GPS del hallazgo.

Quien publica recibe un enlace privado, visible al finalizar y enviado por correo. Solo se almacena su hash. Permite consultar mensajes privados y marcar el animal como reunido con su familia, rescatado o cerrar el aviso. Cada mensaje queda guardado aunque falle la notificación por email. Los datos de quien responde solo los ve la persona que publicó. El enlace vence a los 180 días; el aviso deja de aparecer públicamente después de 30 días. Un caso cerrado no recibe mensajes nuevos ni puede aprobarse como un aviso abierto.

La entrega del correo tiene un límite total de seis segundos, incluyendo DNS, conexión, saludo y autenticación SMTP. Si no termina, se cierra el transporte y la respuesta confirma el aviso guardado con `correoEntregado: false` y su enlace privado. El usuario puede guardarlo desde la pantalla de confirmación. Los avisos no se revierten por fallos de correo.

Elegir “cerrar o retirar” oculta el aviso público y su enlace para redes. Los casos reunidos con su familia o rescatados pueden seguir mostrando esa resolución hasta el vencimiento. Los archivos se sirven mediante enlaces difíciles de adivinar; ocultar o vencer el aviso no borra físicamente la imagen. Antes de publicar debe definirse la retención y limpieza del almacenamiento de acuerdo con la operación del sitio. La revisión previa no reemplaza una respuesta veterinaria o de rescate urgente.

Límites por IP y proceso: tres intentos de publicación por hora y cinco mensajes por hora. Los límites incluyen intentos inválidos. Para varias instancias, usar un almacén de límites compartido y configurar el proxy del hosting correctamente.

## Chequeo de puesta en producción

```powershell
npm run production:check
```

Este comando revisa conexión, migraciones, existencia de un moderador activo, variables de correo, orígenes públicos HTTPS y un directorio absoluto de imágenes. No envía correos ni modifica datos. No puede comprobar por sí solo si el hosting montó realmente un disco persistente. Al faltar configuración devuelve código 1 e indica los pendientes sin imprimir secretos.

En este entorno las URLs siguen siendo locales y la cuenta moderadora es `maxi.7anguita@gmail.com`. Falta confirmar las direcciones/hosting de producción y el almacenamiento persistente. La habilitación del moderador se hizo solamente en la base local; no se publicó el proyecto.

## Mascotas perdidas y actividad privada

La migración `20261102020000_lost_pets` agrega categoría, nombre y características a los avisos existentes. Los anteriores mantienen la categoría `encontrado`; no se borran ni se vuelven a publicar. `/avisos/nuevo?categoria=perdido` permite publicar una mascota perdida con foto, nombre, fecha, zona y características. El listado permite filtrar perdidos/encontrados, localidad y especie. La ficha permite dejar un mensaje de avistamiento y consultar avisos de la categoría opuesta en la misma localidad. Se mantienen revisión previa, vencimiento y contacto privado.

`/mi-actividad` reúne avisos y solicitudes usando sus enlaces privados, sin crear cuentas públicas nuevas. La lista se guarda en `localStorage` del navegador bajo `patitas-actividad` y admite hasta 50 accesos. Se agregan automáticamente al enviar un aviso o una solicitud y al abrir un enlace privado válido anterior. También pueden importarse pegando el enlace en la página. Los enlaces son capacidades de acceso: quien los posee puede ver ese caso. No se deben compartir ni incluir en analítica o logs.

El endpoint `POST /api/mi-actividad` recibe una lista acotada de tokens, consulta sus hashes y devuelve únicamente los estados de los casos válidos. No busca datos por email, no enumera solicitudes por ID y no devuelve tokens, hashes, teléfonos, emails ni observaciones internas de adopción. Los enlaces vencidos quedan marcados como no disponibles en el navegador. Quitar un acceso de la lista no modifica el caso del servidor; se puede deshacer desde la pantalla.

La lista no se sincroniza entre dispositivos ni equivale a una cuenta personal. Para usar otro dispositivo hay que abrir o importar allí los enlaces privados. Los avisos enviados antes de esta mejora se incorporan abriendo o importando su enlace. No se agregaron todavía alertas por zona ni un padrón de voluntariado.
