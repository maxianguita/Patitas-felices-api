const {test}=require('node:test');
const assert=require('node:assert/strict');
const nodemailer=require('nodemailer');
const {sendLink}=require('../service/transactionalEmail');

test('a stalled SMTP delivery reaches its overall deadline and closes the transport',async()=>{
  const original=nodemailer.createTransport;
  const previousUser=process.env.EMAIL_USER,previousPassword=process.env.EMAIL_APP_PASSWORD;
  process.env.EMAIL_USER='test@example.invalid';process.env.EMAIL_APP_PASSWORD='test-only';
  let closed=false;
  nodemailer.createTransport=()=>({sendMail:()=>new Promise(()=>{}),close:()=>{closed=true;}});
  try{
    const started=Date.now();
    await assert.rejects(sendLink({to:'recipient@example.invalid',subject:'Test',message:'Test',url:'http://localhost/private',label:'Test',timeoutMs:80}),/tiempo máximo/);
    assert.ok(Date.now()-started<2000,'The SMTP promise must not leave the caller waiting indefinitely.');
    assert.equal(closed,true);
  }finally{
    nodemailer.createTransport=original;
    if(previousUser===undefined)delete process.env.EMAIL_USER;else process.env.EMAIL_USER=previousUser;
    if(previousPassword===undefined)delete process.env.EMAIL_APP_PASSWORD;else process.env.EMAIL_APP_PASSWORD=previousPassword;
  }
});
