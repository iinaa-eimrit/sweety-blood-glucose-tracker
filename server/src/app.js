import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import { accountRoutes } from './auth.js';
import { calendarDate } from './dates.js';
import { HttpError } from './http-error.js';
import { readingRoutes } from './readings.js';
import { reportRoutes } from './reports.js';

export function createApp(pool, {
  timeZone = 'Asia/Kolkata', secureCookie = false, now = () => new Date(), serveClient = false,
} = {}) {
  const app = express();
  const today = () => calendarDate(now(), timeZone);
  app.use(helmet({
    contentSecurityPolicy: {
      directives: { 'upgrade-insecure-requests': secureCookie ? [] : null },
    },
    strictTransportSecurity: secureCookie,
  }));
  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (req.method !== 'GET' && ['cross-site', 'same-site'].includes(req.get('Sec-Fetch-Site'))) {
      throw new HttpError(403, 'This request must come from the Sweety app.');
    }
    next();
  });
  app.use('/api', express.json({ limit: '10kb' }));

  app.get('/api/health', async (_req, res) => {
    await pool.query('SELECT 1');
    res.json({ status: 'ok' });
  });

  const { router, requireUser } = accountRoutes(pool, { now, today, secureCookie });
  app.use('/api', router);
  app.use('/api/readings', readingRoutes(pool, { requireUser, today }));
  app.use('/api/reports', reportRoutes(pool, { requireUser, today }));
  app.use('/api', (_req, _res, next) => next(new HttpError(404, 'API route not found.')));

  if (serveClient) app.use(express.static(fileURLToPath(new URL('../../dist', import.meta.url))));

  app.use((error, _req, res, next) => {
    if (res.headersSent) return next(error);
    if (error instanceof HttpError) {
      return res.status(error.status).json({ error: error.message, field: error.field });
    }
    if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'Send valid JSON.' });
    if (error.type === 'entity.too.large') return res.status(413).json({ error: 'This request is too large.' });

    console.error(error);
    return res.status(500).json({ error: 'Something went wrong. Please try again.' });
  });

  return app;
}
