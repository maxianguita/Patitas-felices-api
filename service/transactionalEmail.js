const nodemailer = require('nodemailer');
const {
  escapeHtml
} = require('./security');
async function sendLink({
  to,
  subject,
  message,
  url,
  label,
  privateLink = true,
  timeoutMs = 6000
}) {
  if (!process.env.EMAIL_USER || !process.env.EMAIL_APP_PASSWORD) throw new Error('Falta configurar el correo del servidor.');
  const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_APP_PASSWORD
    },
    dnsTimeout: Math.min(timeoutMs, 3000),
    connectionTimeout: Math.min(timeoutMs, 3000),
    greetingTimeout: Math.min(timeoutMs, 3000),
    socketTimeout: Math.min(timeoutMs, 5000)
  });
  const mail = {
    from: 'Patitas Glew <' + process.env.EMAIL_USER + '>',
    to,
    subject,
    text: message + '\n\n' + label + ': ' + url + (privateLink ? '\nEste enlace es privado. No lo compartas.' : ''),
    html: '<main style="font-family:Arial;max-width:600px;margin:30px auto;line-height:1.7"><h1>Patitas Glew</h1><p>' + escapeHtml(message) + '</p><p><a href="' + escapeHtml(url) + '">' + escapeHtml(label) + '</a></p>' + (privateLink ? '<p>Este enlace es privado. No lo compartas.</p>' : '') + '</main>'
  };
  let timer;
  try {
    // Bound the entire delivery, including DNS and SMTP greeting/authentication.
    // Separate socket timeouts alone can exceed the browser request timeout.
    const deadline = new Promise((_, reject) => {
      timer = setTimeout(() => {
        reject(new Error('El correo superó el tiempo máximo de entrega.'));
        try { transporter.close?.(); } catch { /* Delivery is already timed out. */ }
      }, timeoutMs);
    });
    return await Promise.race([transporter.sendMail(mail), deadline]);
  } finally {
    clearTimeout(timer);
    try { transporter.close?.(); } catch { /* Closing must not hide the result. */ }
  }
}
module.exports = {
  sendLink
};
