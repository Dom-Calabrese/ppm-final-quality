import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// Local development only: serve the /api serverless functions from `npm run dev`,
// the same way Vercel does in production. Server-only variables from .env
// (like PPM_DATABASE_URL) go into the Node process here. They are NOT VITE_-prefixed,
// so Vite never puts them in the browser bundle.
function localApi(env) {
  const routes = [
    [/^\/api\/health\/?$/, 'api/health.js'],
    [/^\/api\/orders\/?$/, 'api/orders/index.js'],
    [/^\/api\/orders\/([^/]+)\/?$/, 'api/orders/[id].js', 'id'],
    [/^\/api\/units\/?$/, 'api/units.js'],
    [/^\/api\/inspections\/?$/, 'api/inspections.js'],
    [/^\/api\/pack\/?$/, 'api/pack.js'],
  ];
  return {
    name: 'local-api',
    configureServer(server) {
      if (env.PPM_DATABASE_URL) process.env.PPM_DATABASE_URL = env.PPM_DATABASE_URL;
      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url, 'http://localhost');
        const match = routes.find(([re]) => re.test(url.pathname));
        if (!match) return next();
        const [re, file, param] = match;
        const query = Object.fromEntries(url.searchParams);
        if (param) query[param] = decodeURIComponent(url.pathname.match(re)[1]);
        let raw = '';
        for await (const chunk of req) raw += chunk;
        let parsed = raw;
        try { parsed = raw ? JSON.parse(raw) : {}; } catch { /* leave as text */ }
        Object.assign(req, { query, body: parsed });
        res.status = (code) => { res.statusCode = code; return res; };
        res.json = (obj) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(obj)); return res; };
        try {
          const mod = await server.ssrLoadModule('/' + file);
          await mod.default(req, res);
        } catch (err) {
          console.error('[local-api]', err.message);
          if (!res.headersSent) res.status(500).json({ error: 'Local API error.' });
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [react(), localApi(env)],
  };
});
