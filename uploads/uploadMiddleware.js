const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const uploadDir = path.resolve(process.env.UPLOAD_DIR || path.join(__dirname, '../uploads'));
fs.mkdirSync(uploadDir, {
  recursive: true
});
const extensions = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp'
};
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => cb(null, crypto.randomUUID() + extensions[file.mimetype])
});
const upload = multer({
  storage,
  fileFilter: (_req, file, cb) => extensions[file.mimetype] ? cb(null, true) : cb(Object.assign(new Error('Solo se permiten JPG, PNG y WEBP.'), {
    status: 400
  })),
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 7,
    fields: 60
  }
});
function validSignature(buffer, mime) {
  if (mime === 'image/jpeg') return buffer[0] === 255 && buffer[1] === 216 && buffer[2] === 255;
  if (mime === 'image/png') return buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (mime === 'image/webp') return buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP';
  return false;
}
module.exports = {
  fields: fields => (req, res, next) => upload.fields(fields)(req, res, async error => {
    const files = Object.values(req.files || {}).flat();
    try {
      if (error) throw error;
      for (const file of files) {
        const handle = await fs.promises.open(file.path, 'r');
        let buffer = Buffer.alloc(12);
        try {
          await handle.read(buffer, 0, 12, 0);
        } finally {
          await handle.close();
        }
        if (!validSignature(buffer, file.mimetype)) throw Object.assign(new Error('La imagen no tiene un formato válido.'), {
          status: 400
        });
      }
      res.once('finish', () => {
        if (res.statusCode >= 400) for (const file of files) fs.promises.unlink(file.path).catch(() => {});
      });
      next();
    } catch (err) {
      await Promise.all(files.map(file => fs.promises.unlink(file.path).catch(() => {})));
      res.status(err.status || 400).json({
        message: err.message
      });
    }
  }),
  validSignature
};
