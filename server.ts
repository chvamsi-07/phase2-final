import express, { NextFunction, Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createCampusSyncApp } from './server/app';
import { CampusSyncSqliteDb } from './server/sqliteDb';

const PORT = Number.parseInt(process.env.PORT || '3000', 10);
const IS_PROD = process.env.NODE_ENV === 'production';

async function startServer(): Promise<void> {
  const db = new CampusSyncSqliteDb();
  const app = createCampusSyncApp(db);

  // Explicit JSON error handler for /api before any SPA or static middleware
  app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof SyntaxError && 'body' in err) {
      return res.status(400).json({ error: 'Malformed JSON request body.' });
    }
    console.error('Campus Sync API error:', err);
    return res.status(500).json({ error: 'Internal database server error.' });
  });

  // Frontend middleware / static serving
  const distDir = path.resolve(process.cwd(), 'dist');
  const distIndex = path.join(distDir, 'index.html');
  const useStaticDist = IS_PROD || process.env.npm_lifecycle_event === 'start';

  const registerSpaFallback = () => {
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response) => {
      if (req.path === '/api' || req.path.startsWith('/api/')) {
        return res.status(404).json({ error: 'API route not found.' });
      }
      return res.sendFile(distIndex);
    });
  };

  if (!useStaticDist) {
    try {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } catch (err) {
      if (fs.existsSync(distIndex)) {
        registerSpaFallback();
      } else {
        throw err;
      }
    }
  } else if (fs.existsSync(distDir)) {
    registerSpaFallback();
  }

  // Centralized error handler (never leak raw internals)
  app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof SyntaxError && 'body' in err) {
      return res.status(400).json({ error: 'Malformed JSON request body.' });
    }
    console.error('Campus Sync server error:', err);
    if (req.path === '/api' || req.path.startsWith('/api/')) {
      return res.status(500).json({ error: 'Internal database server error.' });
    }
    return res.status(500).json({ error: 'Internal server error.' });
  });

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Campus Sync listening on http://localhost:${PORT} (SQLite: ${db.displayPath})`);
  });

  const shutdown = () => {
    server.close(() => {
      db.close();
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

startServer().catch((err) => {
  console.error('Failed to start Campus Sync server:', err);
  process.exit(1);
});
