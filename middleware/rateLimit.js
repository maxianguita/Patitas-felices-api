function rateLimit({
  max = 10,
  windowMs = 15 * 60000
} = {}) {
  const entries = new Map();
  return (req, res, next) => {
    const now = Date.now();
    for (const [key, item] of entries) if (item.until <= now) entries.delete(key);
    const key = req.ip || req.socket.remoteAddress;
    let item = entries.get(key);
    if (!item) {
      if (entries.size >= 10000) return res.status(503).json({
        message: 'Intentá nuevamente en unos minutos.'
      });
      item = {
        count: 0,
        until: now + windowMs
      };
      entries.set(key, item);
    }
    if (++item.count > max) {
      res.set('Retry-After', String(Math.ceil((item.until - now) / 1000)));
      return res.status(429).json({
        message: 'Demasiados intentos. Esperá unos minutos.'
      });
    }
    next();
  };
}
module.exports = rateLimit;
