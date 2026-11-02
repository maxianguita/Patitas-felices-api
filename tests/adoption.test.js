const {
  test,
  before,
  after
} = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const {
  spawnSync
} = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs/promises');
require('dotenv').config({
  quiet: true
});
const {
  Client
} = require('pg');
const schema = 'patitas_test_' + crypto.randomBytes(8).toString('hex');
const originalUrl = new URL(process.env.TEST_DATABASE_URL || process.env.DATABASE_URL);
if (!process.env.TEST_DATABASE_URL && !['localhost', '127.0.0.1', '[::1]'].includes(originalUrl.hostname)) {
  throw new Error('Las pruebas requieren una base local o TEST_DATABASE_URL explícita.');
}
const testUrl = new URL(originalUrl);
testUrl.searchParams.set('schema', schema);
process.env.DATABASE_URL = testUrl.href;
process.env.JWT_SECRET = crypto.randomBytes(48).toString('hex');
process.env.NODE_ENV = 'test';
process.env.EMAIL_USER = 'test@example.invalid';
process.env.EMAIL_APP_PASSWORD = 'test-only';
process.env.FRONTEND_URL = process.env.RUN_BROWSER_TESTS === '1' ? 'http://127.0.0.1:5177' : 'http://localhost:5173';
process.env.PUBLIC_API_URL = 'http://localhost:5000';
process.env.UPLOAD_DIR = path.join(require('node:os').tmpdir(), schema);
const emails = [];
require('nodemailer').createTransport = () => ({
  sendMail: async mail => {
    emails.push(mail);
    if(mail.to==='slow-delivery@example.invalid')return new Promise(()=>{});
    return {
      accepted: [mail.to]
    };
  }
});
let database,
  prisma,
  server,
  base,
  created = false;
let org, otherOrg, admin, otherAdmin, superadmin, animal, token, otherToken, superToken, requestId, privateToken;
async function call(url, {
  method = 'GET',
  body,
  auth,
  raw
} = {}) {
  const response = await fetch(base + url, {
    method,
    headers: {
      ...(body && !raw ? {
        'Content-Type': 'application/json'
      } : {}),
      ...(auth ? {
        Authorization: 'Bearer ' + auth
      } : {})
    },
    body: raw || (body ? JSON.stringify(body) : undefined)
  });
  const text = await response.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  return {
    status: response.status,
    data,
    headers: response.headers
  };
}
const interest = email => ({
  animalId: animal.id,
  nombreCompleto: 'Persona <script>privada</script>',
  email,
  telefono: '1112345678',
  localidad: 'Glew',
  vivienda: 'Casa con patio seguro',
  motivo: 'Un hogar responsable',
  aceptaContacto: true
});
before(async () => {
  database = new Client({
    connectionString: originalUrl.href
  });
  await database.connect();
  // Only an isolated schema created by this test is ever dropped.
  assert.match(schema, /^patitas_test_[a-f0-9]{16}$/);
  await database.query(`CREATE SCHEMA "${schema}"`);
  created = true;
  const diff = spawnSync(process.execPath, [path.join(__dirname, '../node_modules/prisma/build/index.js'), 'migrate', 'diff', '--from-empty', '--to-schema', path.join(__dirname, '../prisma/schema.prisma'), '--script'], {
    cwd: path.join(__dirname, '..'),
    env: process.env,
    encoding: 'utf8'
  });
  assert.equal(diff.status, 0, 'Prisma must generate the isolated test schema.');
  await database.query(`SET search_path TO "${schema}"`);
  await database.query(diff.stdout);
  prisma = require('../prismaClient');
  const isolation=await prisma.$queryRaw`SELECT current_schema() AS schema`;
  assert.equal(isolation[0].schema,schema,'All test queries must stay in the isolated schema before any fixture is written.');
  const bcrypt = require('bcrypt');
  const password = await bcrypt.hash('Testing-adoption-123!', 4);
  org = await prisma.organizacion.create({
    data: {
      nombre: 'Refugio real',
      email: 'refugio@example.invalid',
      estado: 'activa',
      localidad: 'Glew',
      latitud: -34.889,
      longitud: -58.378,
      mostrarUbicacion: false
    }
  });
  otherOrg = await prisma.organizacion.create({
    data: {
      nombre: 'Otro refugio',
      email: 'otro@example.invalid',
      estado: 'activa'
    }
  });
  admin = await prisma.usuario.create({
    data: {
      email: 'admin@example.invalid',
      password,
      organizacionId: org.id,
      rol: 'admin'
    }
  });
  otherAdmin = await prisma.usuario.create({
    data: {
      email: 'other@example.invalid',
      password,
      organizacionId: otherOrg.id,
      rol: 'admin'
    }
  });
  superadmin = await prisma.usuario.create({
    data: {
      email: 'moderator@example.invalid',
      password,
      rol: 'superadmin'
    }
  });
  animal = await prisma.animal.create({
    data: {
      nombre: 'Luna <script>',
      tipo: 'perro',
      organizacionId: org.id,
      localidad: 'Glew',
      edadMeses: 24,
      compatibleNinios: 'si',
      tamanio: 'mediano'
    }
  });
  const jwt = require('jsonwebtoken');
  const sign = user => jwt.sign({
    id: user.id,
    version: user.tokenVersion
  }, process.env.JWT_SECRET, {
    expiresIn: '1h'
  });
  token = sign(admin);
  otherToken = sign(otherAdmin);
  superToken = sign(superadmin);
  const app = require('../server');
  server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  base = 'http://127.0.0.1:' + server.address().port;
});
after(async () => {
  if (server) await new Promise(resolve => server.close(resolve));
  if (prisma) await prisma.$disconnect();
  if (database) {
    if (created && /^patitas_test_[a-f0-9]{16}$/.test(schema)) await database.query(`DROP SCHEMA "${schema}" CASCADE`);
    await database.end();
  }
  // Only individual generated files are removed, never user upload directories.
  try {
    for (const file of await fs.readdir(process.env.UPLOAD_DIR)) await fs.unlink(path.join(process.env.UPLOAD_DIR, file));
    await fs.rmdir(process.env.UPLOAD_DIR);
  } catch {}
});
test('readiness confirms the database without exposing configuration',async()=>{const response=await call('/healthz');assert.equal(response.status,200);assert.deepEqual(response.data,{status:'ok'});assert.equal(response.headers.get('cache-control'),'no-store');});
test('public filters, pagination and empty favorites use real records', async () => {
  const result = await call('/api/animales?tipo=perro&localidad=glew&edad=adulto&compatibleNinios=si&pageSize=1');
  assert.equal(result.status, 200);
  assert.equal(result.data.total, 1);
  assert.equal(result.data.items[0].id, animal.id);
  assert.equal((await call('/api/animales?ids=')).data.total, 0);
  assert.equal((await call('/api/animales?organizacion=' + otherOrg.id)).data.total, 0);
  assert.equal((await call('/api/animales?page=1.5')).data.page, 1);
});
test('login signs a versioned session and organization suspension revokes access', async () => {
  const login = await call('/auth/login', {
    method: 'POST',
    body: {
      email: admin.email,
      password: 'Testing-adoption-123!'
    }
  });
  assert.equal(login.status, 200);
  assert.equal((await call('/api/admin/animales', {
    auth: login.data.token
  })).status, 200);
  await prisma.organizacion.update({
    where: {
      id: org.id
    },
    data: {
      estado: 'suspendida'
    }
  });
  assert.equal((await call('/api/admin/animales', {
    auth: token
  })).status, 403);
  assert.equal((await call('/api/animales')).data.total, 0);
  assert.equal((await call('/api/animales/' + animal.id)).status, 404);
  await prisma.organizacion.update({
    where: {
      id: org.id
    },
    data: {
      estado: 'activa'
    }
  });
});
test('public seed is disabled and newly registered organizations await approval', async () => {
  assert.equal((await call('/auth/seed-admin', {
    method: 'POST',
    body: {
      email: 'intruder@example.invalid',
      password: 'secret'
    }
  })).status, 404);
  const response = await call('/auth/registrar-organizacion', {
    method: 'POST',
    body: {
      nombreOrganizacion: 'Pendiente',
      emailOrganizacion: 'pending-org@example.invalid',
      nombreAdministrador: 'Pendiente',
      emailAdministrador: 'pending@example.invalid',
      password: 'Testing-adoption-123!'
    }
  });
  assert.equal(response.status, 201);
  assert.equal(response.data.organizacion.estado, 'pendiente');
  assert.equal((await call('/auth/login', {
    method: 'POST',
    body: {
      email: 'pending@example.invalid',
      password: 'Testing-adoption-123!'
    }
  })).status, 403);
  assert.equal((await call('/api/admin/organizaciones', {
    auth: token
  })).status, 403);
  const moderation = await call('/api/admin/organizaciones/' + response.data.organizacion.id, {
    method: 'PATCH',
    auth: superToken,
    body: {
      estado: 'activa',
      verificada: true
    }
  });
  assert.equal(moderation.status, 200);
  assert.equal(moderation.data.verificada, true);
});
test('a submitted adoption exposes a private tracking link and emails escaped HTML', async () => {
  const response = await call('/api/solicitudes', {
    method: 'POST',
    body: interest('person@example.invalid')
  });
  assert.equal(response.status, 201);
  requestId = response.data.solicitud.id;
  assert.equal(response.data.solicitud.email, undefined);
  assert.ok(response.data.seguimientoUrl);
  privateToken = response.data.seguimientoUrl.split('/').pop();
  assert.match(privateToken, /^[a-f0-9]{64}$/);
  const stored = await prisma.solicitudAdopcion.findUnique({
    where: {
      id: requestId
    }
  });
  assert.notEqual(stored.seguimientoTokenHash, privateToken);
  const email = emails.find(mail => mail.to === 'person@example.invalid');
  assert.ok(email.html.includes(response.data.seguimientoUrl));
  assert.ok(!email.html.includes('<script>privada</script>'));
  assert.ok(email.html.includes('&lt;script&gt;'));
  assert.equal((await call('/api/solicitudes', {
    method: 'POST',
    body: interest('person@example.invalid')
  })).status, 409);
});
test('simultaneous duplicate submissions create only one active request', async () => {
  const results = await Promise.all([1, 2].map(() => call('/api/solicitudes', {
    method: 'POST',
    body: interest('concurrent@example.invalid')
  })));
  assert.deepEqual(results.map(item => item.status).sort(), [201, 409]);
  assert.equal(await prisma.solicitudAdopcion.count({
    where: {
      animalId: animal.id,
      email: 'concurrent@example.invalid'
    }
  }), 1);
});
test('tracking does not expose adopter data, internal observations or hashes', async () => {
  await prisma.solicitudAdopcion.update({
    where: {
      id: requestId
    },
    data: {
      observaciones: 'INTERNAL PRIVATE NOTE'
    }
  });
  const response = await call('/api/seguimiento/' + privateToken);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(response.data.nombreCompleto, undefined);
  assert.equal(response.data.email, undefined);
  assert.equal(response.data.telefono, undefined);
  assert.equal(response.data.observaciones, undefined);
  assert.equal(response.data.seguimientoTokenHash, undefined);
  assert.equal((await call('/api/seguimiento/' + crypto.randomBytes(32).toString('hex'))).status, 404);
  assert.equal((await call('/api/seguimiento/not-a-token')).status, 404);
});
test('organizations cannot access or modify each other’s requests or animals', async () => {
  assert.equal((await call('/api/admin/solicitudes/' + requestId, {
    auth: otherToken
  })).status, 404);
  assert.equal((await call('/api/admin/solicitudes/' + requestId + '/estado', {
    method: 'PATCH',
    auth: otherToken,
    body: {
      estado: 'aprobada'
    }
  })).status, 404);
  assert.equal((await call('/api/admin/animales/' + animal.id, {
    method: 'PUT',
    auth: otherToken,
    body: {
      nombre: 'Changed'
    }
  })).status, 404);
});
test('private tracking reports contact and meeting stages', async () => {
  for (const estado of ['en_contacto', 'encuentro']) {
    const update = await call('/api/admin/solicitudes/' + requestId + '/estado', {
      method: 'PATCH',
      auth: token,
      body: {
        estado
      }
    });
    assert.equal(update.status, 200);
    assert.equal((await call('/api/seguimiento/' + privateToken)).data.estado, estado);
  }
});
test('precise map coordinates require explicit public consent', async () => {
  let response = await call('/api/organizaciones');
  assert.equal(response.data.find(item => item.id === org.id).latitud, undefined);
  const update = await call('/api/admin/organizacion', {
    method: 'PATCH',
    auth: token,
    body: {
      mostrarUbicacion: true,
      latitud: -34.889,
      longitud: -58.378
    }
  });
  assert.equal(update.status, 200);
  response = await call('/api/organizaciones');
  assert.equal(response.data.find(item => item.id === org.id).latitud, -34.889);
});
test('public needs are real, scoped records and can be marked covered', async () => {
  assert.deepEqual((await call('/api/necesidades')).data, []);
  const need = await call('/api/admin/animales/' + animal.id + '/necesidades', {
    method: 'POST',
    auth: token,
    body: {
      descripcion: 'Alimento para recuperación',
      montoNecesario: 15000
    }
  });
  assert.equal(need.status, 201);
  assert.equal((await call('/api/necesidades')).data.length, 1);
  assert.equal((await call('/api/admin/necesidades/' + need.data.id, {
    method: 'PATCH',
    auth: otherToken,
    body: {
      completada: true
    }
  })).status, 404);
  assert.equal((await call('/api/admin/necesidades/' + need.data.id, {
    method: 'PATCH',
    auth: token,
    body: {
      completada: true
    }
  })).status, 200);
  assert.deepEqual((await call('/api/necesidades')).data, []);
});
test('animal edits persist health, compatibility and gallery fields with validation', async () => {
  const response = await call('/api/admin/animales/' + animal.id, {
    method: 'PUT',
    auth: token,
    body: {
      personalidad: 'Tranquila',
      vacunado: true,
      compatibleGatos: 'sin_evaluar',
      videoUrl: 'https://youtu.be/abcd',
      edadMeses: 25
    }
  });
  assert.equal(response.status, 200);
  assert.equal(response.data.personalidad, 'Tranquila');
  assert.equal(response.data.vacunado, true);
  assert.equal((await call('/api/admin/animales/' + animal.id, {
    method: 'PUT',
    auth: token,
    body: {
      videoUrl: 'javascript:alert(1)'
    }
  })).status, 400);
  assert.equal((await call('/api/admin/animales/' + animal.id, {
    method: 'PUT',
    auth: token,
    body: {
      compatibleGatos: 'maybe'
    }
  })).status, 400);
});
test('uploads reject disguised images and accept a valid PNG with a generated filename', async () => {
  const bad = new FormData();
  bad.append('imagen', new Blob(['<svg onload=alert(1)>'], {
    type: 'image/png'
  }), 'unsafe.png');
  assert.equal((await call('/api/admin/animales/' + animal.id, {
    method: 'PUT',
    auth: token,
    raw: bad
  })).status, 400);
  const good = new FormData();
  good.append('fotos', new Blob([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64')], {
    type: 'image/png'
  }), 'photo.png');
  const response = await call('/api/admin/animales/' + animal.id, {
    method: 'PUT',
    auth: token,
    raw: good
  });
  assert.equal(response.status, 200);
  assert.equal(response.data.fotos.length, 1);
  assert.match(response.data.fotos[0], /^\/uploads\/[a-f0-9-]+\.png$/);
});
test('share HTML contains animal-specific social metadata and escapes injected text', async () => {
  const response = await call('/compartir/animales/' + animal.id);
  assert.equal(response.status, 200);
  assert.ok(response.data.includes('og:image'));
  assert.ok(response.data.includes('Luna &lt;script&gt;'));
  assert.ok(!response.data.includes('<script>busca'));
});
test('competing adoption completions allow exactly one winner', async () => {
  const second = await call('/api/solicitudes', {
    method: 'POST',
    body: interest('second@example.invalid')
  });
  assert.equal(second.status, 201);
  const results = await Promise.all([requestId, second.data.solicitud.id].map(id => call('/api/admin/solicitudes/' + id + '/concretar', {
    method: 'PATCH',
    auth: token,
    body: {}
  })));
  assert.deepEqual(results.map(item => item.status).sort(), [200, 409]);
  assert.equal(await prisma.solicitudAdopcion.count({
    where: {
      animalId: animal.id,
      estado: 'adopcion_concretada'
    }
  }), 1);
  assert.equal((await call('/api/animales')).data.items.some(item => item.id === animal.id), false);
  assert.equal((await call('/api/animales/' + animal.id)).status, 404);
});
test('adoption stories require explicit publication and contain no adopter details', async () => {
  assert.deepEqual((await call('/api/historias')).data, []);
  const edit = await call('/api/admin/animales/' + animal.id, {
    method: 'PUT',
    auth: token,
    body: {
      historiaPublica: true,
      historiaAdopcion: 'Ya tiene un hogar.'
    }
  });
  assert.equal(edit.status, 200);
  assert.equal((await call('/api/animales/' + animal.id)).status, 200);
  const stories = await call('/api/historias');
  assert.equal(stories.data.length, 1);
  assert.equal(stories.data[0].solicitudes, undefined);
});
let foundId, foundToken;
function foundForm() {
  const form = new FormData();
  const fields = {
    tipo: 'perro',
    situacion: 'visto',
    descripcion: 'Perro marrón con collar, parece desorientado cerca de la plaza.',
    localidad: 'Glew',
    zona: 'Zona de la plaza, cerca de Av. Espora',
    fechaAvistamiento: new Date().toISOString(),
    nombreContacto: 'Persona que ayuda',
    emailContacto: 'reporter@example.invalid',
    telefonoContacto: '1112345678',
    aceptaContacto: 'true',
    aceptaPublicacion: 'true'
  };
  for (const [key, value] of Object.entries(fields)) form.append(key, value);
  const original = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64');
  const metadata = Buffer.alloc(12 + 13);
  metadata.writeUInt32BE(13, 0);
  metadata.write('tEXt', 4);
  metadata.write('GPS=PRIVATE!!', 8);
  const withMetadata = Buffer.concat([original.subarray(0, 33), metadata, original.subarray(33)]);
  form.append('imagen', new Blob([withMetadata], {
    type: 'image/png'
  }), 'found.png');
  return form;
}
test('found animal submission stays pending and strips location metadata from its image', async () => {
  const response = await call('/api/avisos', {
    method: 'POST',
    raw: foundForm()
  });
  assert.equal(response.status, 201);
  foundId = response.data.id;
  foundToken = response.data.gestionUrl.split('/').pop();
  assert.equal(response.data.estadoRevision, 'pendiente');
  assert.equal(response.data.correoEntregado, true);
  const stored = await prisma.avisoHallazgo.findUnique({
    where: {
      id: foundId
    }
  });
  assert.notEqual(stored.gestionTokenHash, foundToken);
  const image = await fs.readFile(path.join(process.env.UPLOAD_DIR, path.basename(stored.imagen)));
  assert.ok(!image.includes(Buffer.from('GPS=PRIVATE')));
  assert.ok(!image.includes(Buffer.from('tEXt')));
  assert.equal((await call('/api/avisos')).data.total, 0);
  assert.equal((await call('/api/avisos/' + foundId)).status, 404);
  assert.equal((await call('/compartir/avisos/' + foundId)).status, 404);
  assert.ok(emails.some(mail => mail.to === 'reporter@example.invalid' && mail.text.includes(foundToken)));
});
test('a saved found notice still confirms successfully when SMTP never responds',async()=>{
  const form=foundForm();form.set('emailContacto','slow-delivery@example.invalid');form.set('categoria','perdido');form.set('nombreAnimal','Luna');form.set('color','Blanca y negra');form.set('tamanio','mediano');form.set('sexo','hembra');
  const started=Date.now();
  const response=await call('/api/avisos',{method:'POST',raw:form});
  assert.equal(response.status,201);
  assert.equal(response.data.correoEntregado,false);
  assert.ok(response.data.gestionUrl);
  assert.ok(Date.now()-started<10000,'Confirmation must arrive before the browser timeout.');
  const saved=await prisma.avisoHallazgo.findUnique({where:{id:response.data.id}});
  assert.equal(saved.estadoRevision,'pendiente');
  assert.equal(saved.categoria,'perdido');assert.equal(saved.nombreAnimal,'Luna');assert.equal(saved.situacion,'perdido');assert.equal(saved.color,'Blanca y negra');
  assert.equal((await call('/api/avisos/'+saved.id)).status,404);
  assert.equal((await call('/api/admin/avisos/'+saved.id,{method:'PATCH',auth:superToken,body:{estadoRevision:'publicado'}})).status,200);
  const listed=await call('/api/avisos?categoria=perdido');assert.equal(listed.data.total,1);assert.equal(listed.data.items[0].nombreAnimal,'Luna');assert.equal(listed.data.items[0].emailContacto,undefined);
  assert.equal((await call('/api/avisos?categoria=encontrado')).data.total,0);
  const shared=await call('/compartir/avisos/'+saved.id);assert.equal(shared.status,200);assert.ok(shared.data.includes('Luna'));assert.ok(shared.data.includes('og:image'));
  assert.equal(await prisma.avisoHallazgo.count({where:{emailContacto:'slow-delivery@example.invalid'}}),1);
  assert.equal((await call('/api/avisos/gestion/'+response.data.gestionUrl.split('/').pop())).status,200);
  await prisma.avisoHallazgo.update({where:{id:saved.id},data:{estadoRevision:'rechazado',estadoCaso:'cerrado'}});
});
test('only a moderator can publish a found notice and public responses hide contacts and secrets', async () => {
  assert.equal((await call('/api/admin/avisos', {
    auth: token
  })).status, 403);
  assert.equal((await call('/api/admin/avisos/' + foundId, {
    method: 'PATCH',
    auth: token,
    body: {
      estadoRevision: 'publicado'
    }
  })).status, 403);
  const pending = await call('/api/admin/avisos', {
    auth: superToken
  });
  assert.equal(pending.status, 200);
  assert.equal(pending.data[0].emailContacto, 'reporter@example.invalid');
  const approved = await call('/api/admin/avisos/' + foundId, {
    method: 'PATCH',
    auth: superToken,
    body: {
      estadoRevision: 'publicado',
      zona: 'Cerca de la plaza',
      descripcion: 'Perro marrón con collar. Buscamos a su familia.'
    }
  });
  assert.equal(approved.status, 200);
  const listing = await call('/api/avisos?tipo=perro&localidad=glew');
  assert.equal(listing.data.total, 1);
  const response = await call('/api/avisos/' + foundId);
  assert.equal(response.status, 200);
  assert.equal(response.data.zona, 'Cerca de la plaza');
  for (const key of ['nombreContacto', 'emailContacto', 'telefonoContacto', 'gestionTokenHash', 'gestionExpira', 'moderadorId', 'mensajes', 'motivoModeracion']) assert.equal(response.data[key], undefined);
  const shared = await call('/compartir/avisos/' + foundId);
  assert.equal(shared.status, 200);
  assert.ok(shared.data.includes('og:image'));
  assert.ok(!shared.data.includes('reporter@example.invalid'));
});
test('messages are stored privately and the reporter can close the case using their private link', async () => {
  const body = {
    nombre: 'Alguien que ayuda',
    email: 'helper@example.invalid',
    mensaje: 'Creo que conozco a la familia de este perro.',
    aceptaContacto: true
  };
  assert.equal((await call('/api/avisos/' + foundId + '/contacto', {
    method: 'POST',
    body
  })).status, 201);
  const managed = await call('/api/avisos/gestion/' + foundToken);
  assert.equal(managed.status, 200);
  assert.equal(managed.headers.get('cache-control'), 'no-store');
  assert.equal(managed.data.mensajes[0].email, body.email);
  assert.equal((await call('/api/avisos/' + foundId)).data.mensajes, undefined);
  assert.equal((await call('/api/avisos/gestion/' + crypto.randomBytes(32).toString('hex'))).status, 404);
  const closed = await call('/api/avisos/gestion/' + foundToken, {
    method: 'PATCH',
    body: {
      estadoCaso: 'reunido'
    }
  });
  assert.equal(closed.status, 200);
  assert.equal((await call('/api/avisos/' + foundId + '/contacto', {
    method: 'POST',
    body
  })).status, 404);
  assert.equal((await call('/api/avisos/' + foundId)).data.estadoCaso, 'reunido');
  assert.equal((await call('/api/avisos/gestion/' + foundToken, {
    method: 'PATCH',
    body: {
      estadoCaso: 'cerrado'
    }
  })).status, 200);
  assert.equal((await call('/api/avisos/' + foundId)).status, 404);
  assert.equal((await call('/compartir/avisos/' + foundId)).status, 404);
  await prisma.avisoHallazgo.update({
    where: {
      id: foundId
    },
    data: {
      expiraPublicacion: new Date(0)
    }
  });
  assert.equal((await call('/api/avisos/' + foundId)).status, 404);
  assert.equal((await call('/api/avisos')).data.total, 0);
  await prisma.avisoHallazgo.update({
    where: {
      id: foundId
    },
    data: {
      gestionExpira: new Date(0)
    }
  });
  assert.equal((await call('/api/avisos/gestion/' + foundToken)).status, 404);
});
test('JPEG and WEBP metadata removal strips EXIF and XMP without retaining raw private markers', () => {
  const {
    stripMetadata
  } = require('../service/imagePrivacy');
  const jpeg = Buffer.concat([Buffer.from([255, 216, 255, 225, 0, 12]), Buffer.from('GPS-SECRET'), Buffer.from([255, 218, 0, 2, 255, 217])]);
  assert.ok(!stripMetadata(jpeg, 'image/jpeg').includes(Buffer.from('GPS-SECRET')));
  const header = Buffer.from('RIFF0000WEBP', 'ascii');
  const exif = Buffer.concat([Buffer.from('EXIF'), Buffer.from([10, 0, 0, 0]), Buffer.from('GPS-SECRET')]);
  const vp8 = Buffer.concat([Buffer.from('VP8 '), Buffer.from([2, 0, 0, 0]), Buffer.from([0, 0])]);
  const webp = Buffer.concat([header, exif, vp8]);
  webp.writeUInt32LE(webp.length - 8, 4);
  assert.ok(!stripMetadata(webp, 'image/webp').includes(Buffer.from('GPS-SECRET')));
  assert.throws(() => stripMetadata(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), 'image/png'));
});
test('private activity aggregates only the supplied valid capabilities without exposing contacts',async()=>{
 const {hashToken}=require('../service/security');const privateAccess=crypto.randomBytes(32).toString('hex'),unknown=crypto.randomBytes(32).toString('hex');
 const saved=await prisma.avisoHallazgo.create({data:{categoria:'perdido',nombreAnimal:'Nina',tipo:'gato',situacion:'perdido',descripcion:'Gata perdida en Glew, buscamos a su familia.',localidad:'Glew',zona:'Zona de la plaza',imagen:'/uploads/test.png',fechaAvistamiento:new Date(),nombreContacto:'Privado',emailContacto:'private-activity@example.invalid',aceptaContacto:true,estadoRevision:'rechazado',estadoCaso:'cerrado',gestionTokenHash:hashToken(privateAccess),gestionExpira:new Date(Date.now()+86400000),expiraPublicacion:new Date(Date.now()+86400000)}});
 const response=await call('/api/mi-actividad',{method:'POST',body:{avisos:[unknown,privateAccess],solicitudes:[privateToken]}});
 assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'no-store');assert.equal(response.data.avisos.length,1);assert.equal(response.data.avisos[0].id,saved.id);assert.equal(response.data.avisos[0].indice,1);assert.equal(response.data.solicitudes.length,1);assert.equal(response.data.solicitudes[0].id,requestId);
 const serialized=JSON.stringify(response.data);for(const secret of [privateAccess,hashToken(privateAccess),'private-activity@example.invalid','INTERNAL PRIVATE NOTE'])assert.ok(!serialized.includes(secret));
 for(const key of ['emailContacto','nombreContacto','telefonoContacto','gestionTokenHash'])assert.equal(response.data.avisos[0][key],undefined);
 await prisma.avisoHallazgo.update({where:{id:saved.id},data:{gestionExpira:new Date(0)}});
 assert.deepEqual((await call('/api/mi-actividad',{method:'POST',body:{avisos:[privateAccess]}})).data.avisos,[]);
 assert.deepEqual((await call('/api/mi-actividad',{method:'POST',body:{}})).data,{avisos:[],solicitudes:[]});
 assert.equal((await call('/api/mi-actividad',{method:'POST',body:{avisos:['not-a-token']}})).status,400);
 assert.equal((await call('/api/mi-actividad',{method:'POST',body:{avisos:Array(51).fill(unknown)}})).status,400);
});
if (process.env.RUN_BROWSER_TESTS === '1') test('frontend adoption journeys work in a real desktop and mobile browser', async () => {
  const browserAnimal = await prisma.animal.create({
    data: {
      nombre: 'Compañero de prueba',
      tipo: 'gato',
      organizacionId: org.id,
      localidad: 'Glew'
    }
  });
  await require('./browserSmoke')({
    base,
    animalId: browserAnimal.id,
    adminToken: token,
    adminUser: {
      id: admin.id,
      rol: 'admin',
      organizacionId: org.id,
      nombre: 'Prueba local'
    },
    privateToken,
    moderatorToken: superToken,
    moderatorUser: {
      id: superadmin.id,
      rol: 'superadmin',
      nombre: 'Moderador local'
    }
  });
});
test('password recovery emails a single-use token and revokes previous sessions', async () => {
  const response = await call('/auth/olvide-password', {
    method: 'POST',
    body: {
      email: admin.email
    }
  });
  assert.equal(response.status, 200);
  assert.equal(response.data.enlaceDesarrollo, undefined);
  const mail = emails.find(item => item.to === admin.email && item.subject.includes('Recuperar'));
  assert.ok(mail);
  const resetToken = mail.text.match(/token=([a-f0-9]{64})/)[1];
  assert.equal((await call('/auth/restablecer-password', {
    method: 'POST',
    body: {
      token: resetToken,
      nuevaPassword: 'New-password-123!'
    }
  })).status, 200);
  assert.equal((await call('/auth/restablecer-password', {
    method: 'POST',
    body: {
      token: resetToken,
      nuevaPassword: 'Another-password-123!'
    }
  })).status, 400);
  assert.equal((await call('/api/admin/animales', {
    auth: token
  })).status, 401);
  await prisma.solicitudAdopcion.update({
    where: {
      id: requestId
    },
    data: {
      seguimientoExpira: new Date(0)
    }
  });
  assert.equal((await call('/api/seguimiento/' + privateToken)).status, 404);
});
test('login rate limit returns Retry-After', async () => {
  let response;
  for (let i = 0; i < 12; i++) response = await call('/auth/login', {
    method: 'POST',
    body: {
      email: 'missing@example.invalid',
      password: 'incorrect'
    }
  });
  assert.equal(response.status, 429);
  assert.ok(Number(response.headers.get('retry-after')) > 0);
});
test('public report attempts are bounded by IP with Retry-After', async () => {
  let response;
  for (let i = 0; i < 4; i++) response = await call('/api/avisos', {
    method: 'POST',
    body: {}
  });
  assert.equal(response.status, 429);
  assert.ok(Number(response.headers.get('retry-after')) > 0);
});
