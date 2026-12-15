import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { User } from '../models/User.js';
import { COOKIE, cookieOptions, requireAuth, signToken } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { config } from '../config.js';

const router = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: config.NODE_ENV === 'test' ? 1000 : 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
});

const registerSchema = z.object({
  email: z.string().email().max(254),
  username: z.string().regex(/^[a-zA-Z0-9_]{3,24}$/, '3-24 letters, numbers or underscores'),
  password: z.string().min(8).max(128),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1).max(128),
});

function issue(res, user, status = 200) {
  res.cookie(COOKIE, signToken(user), cookieOptions());
  res.status(status).json({ user: user.toPublic() });
}

router.post('/register', authLimiter, validate(registerSchema), async (req, res) => {
  const { email, username, password } = req.body;
  const exists = await User.exists({ $or: [{ email: email.toLowerCase() }, { username }] });
  if (exists) return res.status(409).json({ error: 'Email or username already in use' });
  const user = new User({ email, username }); // role is never taken from the client
  await user.setPassword(password);
  await user.save();
  issue(res, user, 201);
});

router.post('/login', authLimiter, validate(loginSchema), async (req, res) => {
  const user = await User.findOne({ email: req.body.email.toLowerCase() }).select('+passwordHash');
  if (!user || user.disabled || !(await user.checkPassword(req.body.password))) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }
  issue(res, user);
});

router.post('/logout', (_req, res) => {
  const { maxAge, ...opts } = cookieOptions();
  res.clearCookie(COOKIE, opts);
  res.status(204).end();
});

router.get('/me', requireAuth, (req, res) => res.json({ user: req.user.toPublic() }));

export default router;
