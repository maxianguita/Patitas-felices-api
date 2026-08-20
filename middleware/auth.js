// patitas-glew-api/middleware/auth.js
const jwt = require("jsonwebtoken");

exports.auth = (req, res, next) => {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ message: "No autorizado" });

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET || "dev_secret");
    req.user = payload; // { id, email, rol }
    next();
  } catch {
    return res.status(401).json({ message: "Token inválido" });
  }
};

// opcional: roles
exports.requireRole = (role) => (req, res, next) => {
  if (req.user?.rol !== role) return res.status(403).json({ message: "Prohibido" });
  next();
};
