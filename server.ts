import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import express from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const DEV_BOOT_ID = crypto.randomUUID();

function readViteDepsHash(): string | null {
  if (IS_PROD) return null;
  try {
    const metadataPath = path.resolve(__dirname, 'node_modules', '.vite', 'deps', '_metadata.json');
    const raw = fs.readFileSync(metadataPath, 'utf8');
    const parsed = JSON.parse(raw) as { browserHash?: string };
    return typeof parsed.browserHash === 'string' && parsed.browserHash ? parsed.browserHash : null;
  } catch {
    return null;
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '32kb' }));

  app.get('/api/health', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(
      IS_PROD
        ? { ok: true }
        : { ok: true, devBootId: DEV_BOOT_ID, devDepsHash: readViteDepsHash() }
    );
  });

  if (!IS_PROD) {
    app.get('/version.json', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.json({ buildId: DEV_BOOT_ID });
    });
  }

  app.use((err: unknown, req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (req.path.startsWith('/api/') && err instanceof SyntaxError) {
      res.status(400).json({ error: 'Invalid JSON request body' });
      return;
    }
    next(err);
  });

  const httpServer = http.createServer(app);

  let viteReadyPromise: Promise<void> | null = null;

  if (!IS_PROD) {
    const enableHmr = process.env.ENABLE_HMR === 'true';
    let viteMiddlewares: express.RequestHandler | null = null;

    viteReadyPromise = (async () => {
      const { createServer: createViteServer } = await import('vite');
      const devPlugins = [
        {
          name: 'inject-dev-boot-id',
          transformIndexHtml(html: string) {
            const depsHash = readViteDepsHash();
            return html.replace(
              '<head>',
              `<head><script>window.__DEV_BOOT_ID__=${JSON.stringify(DEV_BOOT_ID)};window.__DEV_DEPS_HASH__=${JSON.stringify(depsHash)};</script>`
            );
          },
        },
        ...(enableHmr
          ? []
          : [
              {
                name: 'disable-vite-client-ws',
                enforce: 'post' as const,
                transform(code: string, id: string) {
                  if (id.endsWith('/vite/dist/client/client.mjs') || id.endsWith('\\vite\\dist\\client\\client.mjs')) {
                    const startMarker = 'const transport = normalizeModuleRunnerTransport(';
                    const endMarker = 'let willUnload = false;';
                    const startIdx = code.indexOf(startMarker);
                    const endIdx = code.indexOf(endMarker, startIdx);
                    if (startIdx !== -1 && endIdx !== -1) {
                      const noopTransport =
                        'const transport = normalizeModuleRunnerTransport({ async connect() {}, async disconnect() {}, send() {} });\n';
                      return {
                        code: `${code.slice(0, startIdx)}${noopTransport}${code.slice(endIdx)}`,
                        map: null,
                      };
                    }
                  }
                },
              },
            ]),
      ];

      const vite = await createViteServer({
        server: {
          middlewareMode: true,
          hmr: enableHmr ? { server: httpServer } : false,
          ws: enableHmr ? undefined : false,
        },
        plugins: devPlugins,
        appType: 'spa',
      });
      viteMiddlewares = vite.middlewares;
    })();

    viteReadyPromise.catch((err) => {
      console.error('Failed to initialize Vite dev server:', err);
    });

    app.use((req, res, next) => {
      if (viteMiddlewares) {
        viteMiddlewares(req, res, next);
        return;
      }
      viteReadyPromise!
        .then(() => {
          if (viteMiddlewares) {
            viteMiddlewares(req, res, next);
          } else {
            next();
          }
        })
        .catch(next);
    });
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          const baseName = path.basename(filePath);
          if (
            baseName === 'sw.js' ||
            baseName === 'index.html' ||
            baseName === 'manifest.webmanifest' ||
            baseName === 'version.json'
          ) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      })
    );
    app.get('/{*splat}', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.info(`Server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
