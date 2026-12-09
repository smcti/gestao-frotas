const jwt = require('jsonwebtoken');
const { getCurrentRole } = require('../config/roles');

async function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;

  if (!token) {
    return res.status(401).json({ message: 'Não autenticado' });
  }

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch (err) {
    return res.status(401).json({ message: 'Token inválido ou expirado' });
  }

  try {
    // O papel vem do banco, não do token: remoção/troca de papel vale na hora
    const role = await getCurrentRole(payload.email);
    if (!role) {
      return res.status(401).json({ message: 'Seu acesso ao sistema foi removido' });
    }
    req.user = { ...payload, role }; // { id, name, email, avatar, role }
    next();
  } catch (err) {
    next(err);
  }
}

// Libera a rota só pra quem tem um dos papéis (roles) informados.
// Ex: requireRole('oleo', 'peca') deixa passar óleo e peça, mas barra o gestor.
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user?.role || !roles.includes(req.user.role)) {
      return res.status(403).json({ message: 'Você não tem permissão para fazer isso' });
    }
    next();
  };
}

module.exports = { requireAuth, requireRole };
