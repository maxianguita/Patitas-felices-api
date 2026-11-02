require('dotenv').config({path:process.env.BACKUP_ENV_FILE||'.env',quiet:true});
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {spawnSync}=require('node:child_process');
function main(){
  if(!process.env.DATABASE_URL)throw new Error('Falta configurar DATABASE_URL.');
  const database=new URL(process.env.DATABASE_URL);
  if(!['postgres:','postgresql:'].includes(database.protocol))throw new Error('DATABASE_URL no corresponde a PostgreSQL.');
  const directory=path.resolve(process.env.BACKUP_DIR||'backups');fs.mkdirSync(directory,{recursive:true});
  const name='patitas-'+new Date().toISOString().replace(/[:.]/g,'-')+'-'+crypto.randomBytes(4).toString('hex')+'.dump';
  const destination=path.join(directory,name),dump=process.env.PG_DUMP_PATH||'pg_dump';
  const restore=process.env.PG_RESTORE_PATH||(path.isAbsolute(dump)?path.join(path.dirname(dump),process.platform==='win32'?'pg_restore.exe':'pg_restore'):'pg_restore');
  const env={...process.env,PGHOST:database.hostname,PGPORT:database.port||'5432',PGDATABASE:decodeURIComponent(database.pathname.slice(1)),PGUSER:decodeURIComponent(database.username),PGPASSWORD:decodeURIComponent(database.password),PGSSLMODE:database.searchParams.get('sslmode')||'prefer',PGCONNECT_TIMEOUT:'15'};
  const result=spawnSync(dump,['--format=custom','--no-owner','--no-acl','--file',destination],{env,encoding:'utf8',windowsHide:true,timeout:180000});
  if(result.error||result.status!==0)throw new Error('No se pudo crear el respaldo. Verificá pg_dump, su versión y el acceso a la base. No se imprimieron credenciales.');
  const validation=spawnSync(restore,['--list',destination],{env,encoding:'utf8',windowsHide:true,timeout:15000});
  if(validation.error||validation.status!==0)throw new Error('El archivo se creó pero no pasó la lectura de pg_restore.');
  const bytes=fs.statSync(destination).size,sha256=crypto.createHash('sha256').update(fs.readFileSync(destination)).digest('hex');
  fs.writeFileSync(destination+'.sha256',sha256+'  '+name+'\n',{mode:0o600});
  console.log(JSON.stringify({backup:destination,bytes,archiveReadable:true,sha256}));
}
try{main();}catch(error){console.error(error.message);process.exitCode=1;}
