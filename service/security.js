const crypto = require('node:crypto');
function jwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) throw new Error('JWT_SECRET requiere al menos 32 caracteres aleatorios.');
  return secret;
}
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
})[char]);
const hashToken = token => crypto.createHash('sha256').update(token).digest('hex');
function createTracking() {
  const token = crypto.randomBytes(32).toString('hex');
  return {
    token,
    seguimientoTokenHash: hashToken(token),
    seguimientoExpira: new Date(Date.now() + 180 * 86400000)
  };
}
function trackingUrl(token) {
  return (process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/$/, '') + '/mi-solicitud/' + token;
}
module.exports = {
  jwtSecret,
  escapeHtml,
  hashToken,
  createTracking,
  trackingUrl
};
