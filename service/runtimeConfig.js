const path=require('node:path');
function publicOrigin(value){
  try{const url=new URL(value);return url.protocol==='https:'&&url.pathname==='/'&&!url.search&&!url.hash&&!url.username&&!url.password&&!['localhost','127.0.0.1','[::1]'].includes(url.hostname);}catch{return false;}
}
function validateRuntimeConfig(env=process.env){
  if(env.NODE_ENV!=='production')return;
  for(const key of ['FRONTEND_URL','PUBLIC_API_URL'])if(!publicOrigin(env[key]))throw new Error(key+' debe ser el origen HTTPS público del servicio.');
  let database;try{database=new URL(env.DATABASE_URL);}catch{throw new Error('Falta una DATABASE_URL válida para producción.');}
  if(!['postgres:','postgresql:'].includes(database.protocol)||['localhost','127.0.0.1','[::1]'].includes(database.hostname))throw new Error('La base de producción no puede apuntar a localhost.');
  if(!env.UPLOAD_DIR||!path.isAbsolute(env.UPLOAD_DIR))throw new Error('UPLOAD_DIR debe apuntar al directorio absoluto de fotos en almacenamiento persistente.');
}
module.exports={validateRuntimeConfig,publicOrigin};
