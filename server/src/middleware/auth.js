import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { User } from '../models/User.js';

export const COOKIE = 'br_token';

export function signToken(user) {
  return jwt.sign({ sub: user._id.toString(), role: user.role }, config.JWT_SECRET, {
    expiresIn: config.JWT_EXPIRES_IN,
  });
}

export const cookieOptions = () => ({
  httpOnly: true,
  secure: config.isProd,
  sameSite: 'lax',
  path: '/',
  maxAge: 7 * 24 * 3600 * 1000,
});

// Attaches req.user when a valid token is present; never rejects.
export async function loadUser(req, _res, next) {
  const token = req.cookies?.[COOKIE] || req.get('authorization')?.replace(/^Bearer /, '');
  if (!token) return next();
  try {
    const { sub } = jwt.verify(token, config.JWT_SECRET);
    const user = await User.findById(sub);
    if (user && !user.disabled) req.user = user;
  } catch {
    // invalid/expired token: treat as anonymous
  }
  next();
}

export function requireAuth(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Authentication required' });
  next();
}

export const requireRole = (...roles) => (req, res, next) => {
  if (!req.user) return res.status(401).json({ error: 'Authentication required' });
  if (!roles.includes(req.user.role)) return res.status(403).json({ error: 'Forbidden' });
  next();
};
