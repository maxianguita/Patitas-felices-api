// patitas-glew-api/prismaClient.js

const { PrismaClient } = require('@prisma/client');
const {PrismaPg}=require('@prisma/adapter-pg');

if(!process.env.DATABASE_URL)throw new Error('Falta configurar DATABASE_URL.');
const connection=new URL(process.env.DATABASE_URL);
const schema=connection.searchParams.get('schema')||'public';
if(!/^[A-Za-z_][A-Za-z0-9_]*$/.test(schema))throw new Error('El esquema de PostgreSQL no es válido.');
connection.searchParams.delete('schema');
const adapter=new PrismaPg({
  connectionString:connection.href,
  options:'-c search_path='+schema,
  max:5,
  connectionTimeoutMillis:5000,
  idleTimeoutMillis:30000,
},{schema});
const prisma = new PrismaClient({adapter});

module.exports = prisma;
