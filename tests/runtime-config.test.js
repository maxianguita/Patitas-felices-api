const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const {validateRuntimeConfig}=require('../service/runtimeConfig');
const valid={NODE_ENV:'production',FRONTEND_URL:'https://patitas.example',PUBLIC_API_URL:'https://api.patitas.example',DATABASE_URL:'postgresql://user:password@db.patitas.example/patitas',UPLOAD_DIR:path.resolve('persistent-photos')};
test('production accepts public origins and rejects local database or photo configuration',()=>{
  assert.doesNotThrow(()=>validateRuntimeConfig(valid));
  for(const [key,value]of [['FRONTEND_URL','http://localhost:5178'],['PUBLIC_API_URL','https://api.patitas.example/private'],['DATABASE_URL','postgresql://user:password@localhost/patitas'],['UPLOAD_DIR','uploads']])assert.throws(()=>validateRuntimeConfig({...valid,[key]:value}));
  assert.doesNotThrow(()=>validateRuntimeConfig({NODE_ENV:'development'}));
});
