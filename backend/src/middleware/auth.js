import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { query } from '../db.js';
import { HttpError } from './errors.js';

export function signToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, config.jwtSecret, { expiresIn: '8h' });
}

/** Exige un JWT válido y carga el usuario activo en req.user. */
export async function requireAuth(req, res, next) {
  try {
    const header = req.headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) throw new HttpError(401, 'Inicia sesión para continuar.');
    let payload;
    try {
      payload = jwt.verify(String(token), config.jwtSecret);
    } catch {
      throw new HttpError(401, 'Tu sesión venció. Vuelve a iniciar sesión.');
    }
    const { rows } = await query(
      `SELECT u.id, u.code, u.dni, u.full_name, u.email, u.phone, u.school, u.role, u.office_id, u.is_active,
              o.name AS office_name
         FROM users u LEFT JOIN offices o ON o.id = u.office_id WHERE u.id = $1`,
      [payload.sub],
    );
    const user = rows[0];
    if (!user || !user.is_active) throw new HttpError(401, 'Tu cuenta no está activa.');
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

export const requireRole =
  (...roles) =>
  (req, res, next) => {
    if (!roles.includes(req.user?.role)) return next(new HttpError(403, 'No tienes permiso para esta sección.'));
    next();
  };
