import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

const DESK_ENTRY = '/meh1a-d3sk-1e1e.html';

const isDeskRequest = (url: string) => {
  const path = url.split('?')[0] || '';
  return path === '/meh1a-d3sk-1e1e' || path.startsWith('/meh1a-d3sk-1e1e/');
};

const deskEntryPlugin = (): Plugin => {
  const rewrite = (req: { url?: string }) => {
    const url = req.url || '';
    if (!isDeskRequest(url)) return;
    const queryIndex = url.indexOf('?');
    const query = queryIndex >= 0 ? url.slice(queryIndex) : '';
    req.url = `${DESK_ENTRY}${query}`;
  };

  return {
    name: 'desk-entry',
    enforce: 'pre',
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        rewrite(req);
        next();
      });
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, _res, next) => {
        rewrite(req);
        next();
      });
    },
  };
};

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const rawPort = env.PORT || env.VITE_PORT || process.env.PORT;
  const parsedPort = rawPort ? Number(rawPort) : 0;
  const port = Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 0;

  return {
    plugins: [react(), deskEntryPlugin()],
    build: {
      rollupOptions: {
        input: {
          main: resolve(__dirname, 'index.html'),
          desk: resolve(__dirname, 'meh1a-d3sk-1e1e.html'),
        },
      },
    },
    server: {
      port,
      strictPort: false,
      proxy: {
        '/api': {
          target: 'http://localhost:8081/',
          changeOrigin: true,
          secure: false,
          timeout: 600_000,
          proxyTimeout: 600_000,
          configure: (proxy) => {
            proxy.on('error', (err, _req, res) => {
              console.error('[vite] backend proxy error:', err.message);
              if (res && !res.headersSent && typeof res.writeHead === 'function') {
                res.writeHead(502, { 'Content-Type': 'application/json' });
                res.end(
                  JSON.stringify({
                    success: false,
                    code: 'BACKEND_UNREACHABLE',
                    message:
                      'API server is not running on http://localhost:8081. Start the backend with npm run dev in multiprodcutbackend.',
                  })
                );
              }
            });
          },
        },
      },
    },
  };
});
