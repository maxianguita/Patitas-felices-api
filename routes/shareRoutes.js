const router = require('express').Router();
const prisma = require('../prismaClient');
const {
  escapeHtml: e
} = require('../service/security');
router.get('/animales/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) return res.sendStatus(404);
  const animal = await prisma.animal.findFirst({
    where: {
      id,
      organizacion: {
        is: {
          estado: 'activa'
        }
      },
      OR: [{
        publicado: true,
        adoptado: false
      }, {
        adoptado: true,
        historiaPublica: true
      }]
    },
    select: {
      nombre: true,
      historia: true,
      imageUrl: true,
      imagen: true,
      localidad: true,
      adoptado: true
    }
  });
  if (!animal) return res.sendStatus(404);
  const front = (process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/$/, '');
  const api = (process.env.PUBLIC_API_URL || `http://localhost:${process.env.PORT || 5000}`).replace(/\/$/, '');
  const url = `${front}/adoptar/${id}`;
  const title = `${animal.nombre} ${animal.adoptado ? 'encontró una familia' : 'busca una familia'} | Patitas Glew`;
  const description = (animal.historia || 'Conocé su historia y ayudá a difundir.').slice(0, 250);
  const image = animal.imageUrl || (animal.imagen ? `/uploads/${animal.imagen}` : '');
  const imageUrl = image ? new URL(image, api).href : `${front}/patitas.png`;
  res.type('html').send(`<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(title)}</title><meta name="description" content="${e(description)}"><meta property="og:title" content="${e(title)}"><meta property="og:description" content="${e(description)}"><meta property="og:image" content="${e(imageUrl)}"><meta property="og:url" content="${e(api + '/compartir/animales/' + id)}"><meta property="og:type" content="website"><meta name="twitter:card" content="summary_large_image"><link rel="canonical" href="${e(url)}"></head><body style="font-family:system-ui;max-width:640px;margin:40px auto;padding:24px"><h1>${e(title)}</h1><img style="max-width:100%" src="${e(imageUrl)}" alt="${e(animal.nombre)}"><p>${e(description)}</p><a href="${e(url)}">Ver ficha completa</a><script>window.location.replace(${JSON.stringify(url).replace(/</g, '\\u003c')})</script></body></html>`);
});
router.get('/avisos/:id', async (req,res) => {
  const id=Number(req.params.id);
  if(!Number.isSafeInteger(id)||id<1)return res.sendStatus(404);
  const {publicFields,visible}=require('./foundRoutes');
  const aviso=await prisma.avisoHallazgo.findFirst({where:{id,...visible()},select:publicFields});
  if(!aviso)return res.sendStatus(404);
  const front=(process.env.FRONTEND_URL||'http://localhost:5173').replace(/\/$/,''),api=(process.env.PUBLIC_API_URL||`http://localhost:${process.env.PORT||5000}`).replace(/\/$/,'');
  const url=front+'/avisos/'+id,title=aviso.categoria==='perdido'?`${aviso.nombreAnimal||'Mascota'} se perdió en ${aviso.localidad} | Patitas Glew`:`${aviso.tipo==='perro'?'Perro':'Gato'} encontrado en ${aviso.localidad} | Patitas Glew`,description=aviso.descripcion.slice(0,250),image=new URL(aviso.imagen,api).href;
  res.type('html').send(`<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(title)}</title><meta name="description" content="${e(description)}"><meta property="og:title" content="${e(title)}"><meta property="og:description" content="${e(description)}"><meta property="og:image" content="${e(image)}"><meta property="og:url" content="${e(api+'/compartir/avisos/'+id)}"><meta property="og:type" content="website"><meta name="twitter:card" content="summary_large_image"><link rel="canonical" href="${e(url)}"></head><body style="font-family:system-ui;max-width:640px;margin:40px auto;padding:24px"><h1>${e(title)}</h1><img style="max-width:100%" src="${e(image)}" alt="Animal encontrado"><p>${e(description)}</p><a href="${e(url)}">Ver el aviso y ayudar</a><script>window.location.replace(${JSON.stringify(url).replace(/</g,'\\u003c')})</script></body></html>`);
});
module.exports = router;
