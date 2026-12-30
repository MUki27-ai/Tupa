import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { BACKEND_ROOT, config } from './config.js';
import authRoutes from './routes/auth.js';
import procedureRoutes from './routes/procedures.js';
import requestRoutes, { paymentsRouter } from './routes/requests.js';
import officeRoutes from './routes/office.js';
import adminRoutes from './routes/admin.js';
import reportRoutes from './routes/reports.js';
import { notificationsRouter, verifyRouter } from './routes/misc.js';
import { errorHandler, notFound } from './middleware/errors.js';
import { query } from './db.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(
    cors({
      origin: config.frontendUrl.split(',').map((s) => s.trim()),
      exposedHeaders: ['Content-Disposition'],
    }),
  );
  app.use(express.json({ limit: '200kb' }));

  app.get('/api/health', async (req, res) => {
    try {
      await query('SELECT 1');
      res.json({ status: 'ok', database: 'ok', time: new Date().toISOString() });
    } catch {
      res.status(503).json({ status: 'degraded', database: 'down' });
    }
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/procedures', procedureRoutes);
  app.use('/api/requests', requestRoutes);
  app.use('/api/payments', paymentsRouter);
  app.use('/api/office', officeRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/reports', reportRoutes);
  app.use('/api/notifications', notificationsRouter);
  app.use('/api/verify', verifyRouter);

  app.use('/api', notFound);

  // En producción (un solo servicio en la nube) la API también sirve el frontend compilado.
  const dist = path.resolve(BACKEND_ROOT, '../frontend/dist');
  if (config.serveFrontend && fs.existsSync(path.join(dist, 'index.html'))) {
    app.use(express.static(dist, { maxAge: '7d', index: false }));
    app.get(/^(?!\/api\/).*/, (req, res) => res.sendFile(path.join(dist, 'index.html')));
  }

  app.use(errorHandler);
  return app;
}
