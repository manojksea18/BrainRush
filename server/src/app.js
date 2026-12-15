import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';
import { config } from './config.js';
import { loadUser } from './middleware/auth.js';
import authRoutes from './routes/auth.js';
import adminRoutes from './routes/admin.js';
import gameRoutes from './routes/games.js';
import leaderboardRoutes from './routes/leaderboards.js';
import playerRoutes from './routes/players.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(cors({ origin: config.corsOrigins, credentials: true }));
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());
  app.use(loadUser);

  app.get('/api/health', (_req, res) =>
    res.json({ ok: true, mongo: mongoose.connection.readyState === 1 ? 'up' : 'down' })
  );
  app.use('/api/auth', authRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/games', gameRoutes);
  app.use('/api/leaderboards', leaderboardRoutes);
  app.use('/api/players', playerRoutes);

  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));
  // Express 5 forwards async errors here.
  app.use((err, _req, res, _next) => {
    if (err.code === 11000) return res.status(409).json({ error: 'Duplicate value' });
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON' });
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  });
  return app;
}
