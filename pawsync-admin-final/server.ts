import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { createApiApp } from './src/server/app';
import { createDatabase } from './src/server/db';
import { seedDatabase } from './src/server/seed';

async function startServer() {
  const db = createDatabase();
  seedDatabase(db);

  const app = createApiApp(db);
  const port = Number(process.env.PORT ?? 3000);

  // Align OpenAPI route with Springdoc link used by Angular header
  app.get('/swagger-ui.html', (_req, res) => {
    res.redirect('/api/docs');
  });

  const angularDistDir = path.resolve(
    process.cwd(),
    'frontend/dist/pawsync-angular/browser'
  );
  if (fs.existsSync(angularDistDir)) {
    app.use(express.static(angularDistDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(angularDistDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Angular build output not found');
      }
    });
  } else {
    app.get('*', (_req, res) => {
      res
        .status(503)
        .send(
          'Angular frontend build output not found. Run "npm --prefix frontend run build" first.'
        );
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`PawSync Angular + API server listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
