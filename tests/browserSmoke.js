const assert = require('node:assert/strict');
const {
  spawn,
  spawnSync
} = require('node:child_process');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
module.exports = async function browserSmoke({
  base,
  animalId,
  adminToken,
  adminUser,
  privateToken,
  moderatorToken,
  moderatorUser
}) {
  const front = path.resolve(__dirname, '../../patitas-glew');
  const frontend = 'http://127.0.0.1:5177';
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'patitas-browser-'));
  let vite, chrome, socket;
  const problems = [];
  const progress = message => console.log('[browser] ' + message);
  try {
    progress('Building production frontend');
    const built = spawnSync(process.execPath, [path.join(front, 'node_modules/vite/bin/vite.js'), 'build', '--configLoader', 'runner'], {
      cwd: front,
      env: {
        ...process.env,
        VITE_API_URL: base,
        VITE_IMAGES_BASE: base
      },
      windowsHide: true,
      encoding: 'utf8'
    });
    assert.equal(built.status, 0, 'Frontend must build: ' + built.stderr);
    progress('Starting Vite preview');
    vite = spawn(process.execPath, [path.join(front, 'node_modules/vite/bin/vite.js'), 'preview', '--configLoader', 'runner', '--host', '127.0.0.1', '--port', '5177', '--strictPort'], {
      cwd: front,
      env: {
        ...process.env,
        VITE_API_URL: base,
        VITE_IMAGES_BASE: base
      },
      windowsHide: true,
      stdio: 'ignore'
    });
    for (let i = 0; i < 100; i++) {
      try {
        if ((await fetch(frontend)).ok) break;
      } catch {}
      if (i === 99) throw new Error('Vite did not start.');
      await pause(100);
    }
    progress('Starting Chrome');
    chrome = spawn(process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', ['--headless=new', '--no-sandbox', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank'], {
      windowsHide: true,
      stdio: 'ignore'
    });
    let port;
    for (let i = 0; i < 100; i++) {
      try {
        port = (await fs.readFile(path.join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0];
        break;
      } catch {}
      await pause(100);
    }
    assert.ok(port, 'Chrome DevTools must start.');
    progress('Connecting DevTools');
    const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    const target = targets.find(item => item.type === 'page');
    socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('DevTools socket timeout')), 5000);
      socket.onopen = () => {
        clearTimeout(timeout);
        resolve();
      };
      socket.onerror = reject;
    });
    let seq = 0;
    const pending = new Map();
    socket.onmessage = event => {
      const message = JSON.parse(event.data);
      if (message.id) {
        const request = pending.get(message.id);
        pending.delete(message.id);
        if (message.error) request.reject(new Error(message.error.message));else request.resolve(message.result);
      } else if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') problems.push(message.params.args.map(arg => arg.value || arg.description).join(' '));else if (message.method === 'Network.responseReceived' && message.params.response.status >= 400) problems.push('HTTP ' + message.params.response.status + ' ' + message.params.response.url);else if (message.method === 'Runtime.exceptionThrown') problems.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
    };
    const command = (method, params = {}) => new Promise((resolve, reject) => {
      const id = ++seq;
      const timeout = setTimeout(() => {
        pending.delete(id);
        reject(new Error('DevTools timeout: ' + method));
      }, 10000);
      pending.set(id, {
        resolve: value => {
          clearTimeout(timeout);
          resolve(value);
        },
        reject: error => {
          clearTimeout(timeout);
          reject(error);
        }
      });
      socket.send(JSON.stringify({
        id,
        method,
        params
      }));
    });
    const evaluate = async expression => {
      const result = await command('Runtime.evaluate', {
        expression,
        returnByValue: true,
        awaitPromise: true
      });
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
      return result.result.value;
    };
    const wait = async expression => {
      for (let i = 0; i < 150; i++) {
        if (await evaluate(expression)) return;
        await pause(100);
      }
      throw new Error('Browser condition timed out: ' + expression + '; ' + JSON.stringify(await evaluate('({ready:document.readyState,url:location.href,body:document.body.innerText.slice(0,1600)})')) + '; Runtime: ' + JSON.stringify(problems));
    };
    const navigate = async route => {
      await command('Page.navigate', {
        url: frontend + route
      });
      await wait("document.readyState==='complete' && !!document.querySelector('main')");
    };
    await command('Page.enable');
    await command('Page.setDownloadBehavior', {
      behavior: 'allow',
      downloadPath: path.join(profile, 'downloads')
    });
    await command('Runtime.enable');
    await command('Network.enable');
    await command('Emulation.setDeviceMetricsOverride', {
      width: 1365,
      height: 1000,
      deviceScaleFactor: 1,
      mobile: false
    });
    progress('Opening catalog');
    await navigate('/adoptar');
    await wait("document.body.innerText.includes('Encontrá a tu compañero') && !!document.querySelector('main ul li')");
    assert.equal(await evaluate('document.documentElement.scrollWidth <= window.innerWidth'), true, 'Desktop must fit the viewport.');
    const screenshotDir = path.join(front, 'artifacts');
    await fs.mkdir(screenshotDir, {
      recursive: true
    });
    await fs.writeFile(path.join(screenshotDir, 'catalogo-desktop.png'), Buffer.from((await command('Page.captureScreenshot', {
      format: 'png',
      captureBeyondViewport: false
    })).data, 'base64'));
    await navigate('/adoptar/' + animalId);
    await wait("Array.from(document.querySelectorAll('button')).some(b=>b.innerText.includes('Quiero adoptar'))");
    await evaluate("Array.from(document.querySelectorAll('button')).find(b=>b.title==='Guardar favorito').click()");
    await evaluate("Array.from(document.querySelectorAll('button')).find(b=>b.innerText.includes('Descargar cartel con QR')).click()");
    await wait("document.body.innerText.includes('Cartel descargado')");
    await navigate('/favoritos');
    await wait("!!document.querySelector('main a[href=\"/adoptar/" + animalId + "\"]')");
    await navigate('/adoptar/' + animalId);
    await wait("Array.from(document.querySelectorAll('button')).some(b=>b.innerText.includes('Quiero adoptar'))");
    await evaluate("Array.from(document.querySelectorAll('button')).find(b=>b.innerText.includes('Quiero adoptar')).click()");
    await wait("!!document.querySelector('[role=dialog]')");
    await evaluate(`(()=>{const values={nombreCompleto:'Prueba de navegador',email:'browser@example.invalid',telefono:'1112345678',localidad:'Glew',vivienda:'casa_con_patio',otrosAnimales:'no',motivo:'Quiero ofrecer un hogar responsable'};for(const[name,value]of Object.entries(values)){const element=document.querySelector('[name="'+name+'"]');const prototype=element.tagName==='SELECT'?HTMLSelectElement.prototype:element.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(prototype,'value').set.call(element,value);element.dispatchEvent(new Event(element.tagName==='SELECT'?'change':'input',{bubbles:true}));}document.querySelector('[name=aceptaContacto]').click();})()`);
    await evaluate("document.querySelector('[role=dialog] form').requestSubmit()");
    await wait("document.body.innerText.includes('Solicitud enviada') && !!Array.from(document.querySelectorAll('a')).find(a=>a.innerText==='Seguir mi solicitud')");
    await evaluate("Array.from(document.querySelectorAll('a')).find(a=>a.innerText==='Seguir mi solicitud').click()");
    await wait("document.body.innerText.includes('Tu solicitud de adopción') && document.body.innerText.includes('Solicitud recibida')");
    assert.ok(!(await evaluate('document.body.innerText')).includes('browser@example.invalid'));
    await navigate('/necesidades');
    await wait("document.body.innerText.includes('Todavía no hay necesidades publicadas')");
    await navigate('/historias');
    await wait("document.body.innerText.includes('Ya encontraron una familia')");
    await command('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 844,
      deviceScaleFactor: 1,
      mobile: true
    });
    await navigate('/adoptar');
    await wait("!!document.querySelector('main ul li')");
    assert.equal(await evaluate('document.documentElement.scrollWidth <= window.innerWidth'), true, 'Mobile must fit the viewport.');
    await fs.writeFile(path.join(screenshotDir, 'catalogo-mobile.png'), Buffer.from((await command('Page.captureScreenshot', {
      format: 'png',
      captureBeyondViewport: false
    })).data, 'base64'));
    await evaluate(`localStorage.setItem('token',${JSON.stringify(adminToken)});localStorage.setItem('usuario',${JSON.stringify(JSON.stringify(adminUser))});`);
    await navigate('/admin/animales/' + animalId + '/editar');
    await wait("!!document.querySelector('[name=compatibleNinios]')");
    assert.ok((await evaluate('document.body.innerText')).includes('Necesidades de este animal'));
    await navigate('/admin/comunidad');
    await wait("document.body.innerText.includes('Guardar perfil')");
    progress('Testing mobile found-animal report');
    await evaluate("localStorage.removeItem('token');localStorage.removeItem('usuario');");
    await navigate('/avisos');
    await wait("document.body.innerText.includes('Publicar un aviso')");
    assert.equal(await evaluate('document.documentElement.scrollWidth <= window.innerWidth'), true, 'Found list must fit mobile.');
    await navigate('/avisos/nuevo?categoria=perdido');
    await wait("!!document.querySelector('[name=fotoGaleria]')");
    assert.equal(await evaluate('document.documentElement.scrollWidth <= window.innerWidth'), true, 'Found form must fit mobile.');
    await fs.writeFile(path.join(screenshotDir, 'publicar-aviso-mobile.png'), Buffer.from((await command('Page.captureScreenshot', {
      format: 'png',
      captureBeyondViewport: false
    })).data, 'base64'));
    await evaluate(`(async()=>{const response=await fetch('/patitas.png');const blob=await response.blob();const files=new DataTransfer();files.items.add(new File([blob],'animal.png',{type:'image/png'}));const input=document.querySelector('[name=fotoGaleria]');input.files=files.files;input.dispatchEvent(new Event('change',{bubbles:true}));})()`);
    await wait("!!document.querySelector('img[alt=\"Foto del animal que vas a publicar\"]') && !document.body.innerText.includes('Preparando foto...')");
    await evaluate(`(()=>{const now=new Date();now.setMinutes(now.getMinutes()-now.getTimezoneOffset());const values={nombreAnimal:'Mora',tipo:'gato',situacion:'perdido',localidad:'Glew',zona:'Cerca de la plaza',fechaAvistamiento:now.toISOString().slice(0,16),descripcion:'Gato blanco y negro encontrado cerca de la plaza. Buscamos su familia.',nombreContacto:'Prueba mobile',emailContacto:'mobile@example.invalid'};for(const[name,value]of Object.entries(values)){const element=document.querySelector('[name="'+name+'"]');const prototype=element.tagName==='SELECT'?HTMLSelectElement.prototype:element.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(prototype,'value').set.call(element,value);element.dispatchEvent(new Event(element.tagName==='SELECT'?'change':'input',{bubbles:true}));}document.querySelectorAll('main input[type=checkbox]').forEach(el=>el.click());})()`);
    await evaluate("document.querySelector('main form').requestSubmit()");
    await wait("document.body.innerText.includes('Recibimos tu aviso')");
    const privateUrl = await evaluate("Array.from(document.querySelectorAll('a')).find(a=>a.innerText==='Gestionar mi aviso').href");
    const owned = await (await fetch(base + '/api/avisos/gestion/' + privateUrl.split('/').pop())).json();
    assert.equal((await (await fetch(base + '/api/avisos/' + owned.id)).json()).id, undefined, 'Pending report must not be public.');
    progress('Testing private activity without an account');
    await navigate('/mi-actividad');await wait("document.querySelectorAll('main ul li').length===2");
    assert.ok((await evaluate('document.body.innerText')).includes('Buscamos a Mora'));
    assert.ok((await evaluate('document.body.innerText')).includes('Pendiente de revisión'));
    assert.equal(await evaluate('document.documentElement.scrollWidth <= window.innerWidth'),true,'Activity must fit mobile.');
    await fs.writeFile(path.join(screenshotDir,'mi-actividad-mobile.png'),Buffer.from((await command('Page.captureScreenshot',{format:'png',captureBeyondViewport:false})).data,'base64'));
    await evaluate("Array.from(document.querySelectorAll('button')).find(b=>b.innerText==='Mis solicitudes').click()");await wait("document.querySelectorAll('main ul li').length===1");
    await evaluate("Array.from(document.querySelectorAll('button')).find(b=>b.innerText==='Todo').click()");await wait("document.querySelectorAll('main ul li').length===2");
    await evaluate("Array.from(document.querySelectorAll('button')).find(b=>b.innerText==='Quitar de esta lista').click()");await wait("document.querySelectorAll('main ul li').length===1");
    await evaluate("Array.from(document.querySelectorAll('button')).find(b=>b.innerText==='Deshacer').click()");await wait("document.querySelectorAll('main ul li').length===2");
    await evaluate(`(()=>{const input=document.querySelector('main input[type=url]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,${JSON.stringify(frontend+'/mi-solicitud/'+privateToken)});input.dispatchEvent(new Event('input',{bubbles:true}));})()`);
    await evaluate("document.querySelector('main form').requestSubmit()");await wait("document.querySelectorAll('main ul li').length===3");

    await navigate('/');
    await wait("document.body.innerText.includes('Todavía no hay avisos aprobados para mostrar')");
    assert.equal(await evaluate(`!!document.querySelector('[aria-labelledby="avisos-inicio-title"] a[href="/avisos/${owned.id}"]')`),false,'Pending notices must not appear in the home feed.');
    await evaluate(`localStorage.setItem('token',${JSON.stringify(moderatorToken)});localStorage.setItem('usuario',${JSON.stringify(JSON.stringify(moderatorUser))});`);
    await navigate('/admin/avisos');
    await wait("document.body.innerText.includes('mobile@example.invalid')");
    await evaluate("Array.from(document.querySelectorAll('button')).find(b=>b.innerText==='Aprobar publicación').click()");
    await wait("document.body.innerText.includes('No hay avisos en esta lista')");
    await navigate('/');
    await wait(`!!document.querySelector('[aria-labelledby="avisos-inicio-title"] a[href="/avisos/${owned.id}"]')`);
    assert.ok(!(await evaluate("document.querySelector('[aria-labelledby=avisos-inicio-title]').innerText")).includes('mobile@example.invalid'),'Home feed must not expose reporter contacts.');
    assert.equal(await evaluate('document.documentElement.scrollWidth <= window.innerWidth'),true,'The home feed must fit mobile.');
    await evaluate("document.querySelector('[aria-labelledby=avisos-inicio-title]').scrollIntoView({block:'start'})");
    await fs.writeFile(path.join(screenshotDir,'inicio-encontrados-mobile.png'),Buffer.from((await command('Page.captureScreenshot',{format:'png',captureBeyondViewport:false})).data,'base64'));
    await evaluate("localStorage.removeItem('token');localStorage.removeItem('usuario');");
    await navigate('/avisos/' + owned.id);
    await wait("document.body.innerText.includes('Buscamos a Mora')");
    assert.ok(!(await evaluate('document.body.innerText')).includes('mobile@example.invalid'), 'Reporter email must stay private.');
    await fs.writeFile(path.join(screenshotDir, 'aviso-publico-mobile.png'), Buffer.from((await command('Page.captureScreenshot', {
      format: 'png',
      captureBeyondViewport: false
    })).data, 'base64'));
    await evaluate("document.querySelector('a[href=\"#contactar-aviso\"]').click()");
    await wait("location.hash==='#contactar-aviso'");
    await evaluate(`(()=>{const values={nombre:'Ayuda desde mobile',email:'helper-mobile@example.invalid',mensaje:'Reconozco al gato y puedo ayudar a contactar a su familia.'};for(const[name,value]of Object.entries(values)){const el=document.querySelector('[name="'+name+'"]');Object.getOwnPropertyDescriptor(el.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype,'value').set.call(el,value);el.dispatchEvent(new Event('input',{bubbles:true}));}document.querySelector('main input[type=checkbox]').click();})()`);
    await evaluate("document.querySelector('main form').requestSubmit()");
    await wait("document.body.innerText.includes('Tu mensaje quedó guardado')");
    await navigate('/avisos/gestion/' + privateUrl.split('/').pop());
    await wait("document.body.innerText.includes('helper-mobile@example.invalid')");
    await wait("document.body.innerText.includes('Mensajes privados')");
    await evaluate("document.querySelector('main form').requestSubmit()");
    await wait("document.body.innerText.includes('Volvió con su familia') && !Array.from(document.querySelectorAll('button')).some(b=>b.innerText==='Cerrar el caso')");
    assert.deepEqual(problems, [], 'The browser must have no unhandled runtime exceptions.');
    console.log('Browser verified: desktop/mobile catalog, detail, favorites, adoption form, private tracking, real needs, stories, animal editor and organization profile.');
  } finally {
    if (socket) socket.close();
    if (chrome) chrome.kill();
    if (vite) vite.kill();
    // Chrome profile remains in OS temporary storage; no recursive removal.
  }
};
