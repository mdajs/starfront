import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { syncClubData } from './scripts/sync-chess.mjs';

function chessSyncMiddleware() {
  return {
    name: 'yume-chess-sync-api',
    configureServer(server) {
      server.middlewares.use('/api/sync', async (req, res) => {
        if (req.method !== 'POST' && req.method !== 'GET') {
          res.statusCode = 405;
          res.end(JSON.stringify({ error: 'Method not allowed' }));
          return;
        }
        try {
          const logs = [];
          const snapshot = await syncClubData('club-d823d67a', (msg) => {
            logs.push(msg);
            console.log(msg);
          });
          res.setHeader('Content-Type', 'application/json');
          res.statusCode = 200;
          res.end(JSON.stringify({ ok: true, logs, snapshot }));
        } catch (err) {
          res.setHeader('Content-Type', 'application/json');
          res.statusCode = 500;
          res.end(JSON.stringify({ ok: false, error: err.message }));
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), chessSyncMiddleware()],
});
