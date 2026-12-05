import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import express from 'express';
import type webPushType from 'web-push';
import {
  isValidPushEndpoint,
  shouldSendPushNow,
  validatePushSubscriptionPayload,
  type PushRecord,
} from './src/utils/pushUtils.ts';

const require = createRequire(import.meta.url);
const webpush = require('web-push') as typeof webPushType;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const DATA_DIR = path.resolve(__dirname, '.data');
const VAPID_FILE = path.join(DATA_DIR, 'vapid-keys.json');
const SUBS_FILE = path.join(DATA_DIR, 'push-subscriptions.json');

interface VapidKeys {
  publicKey: string;
  privateKey: string;
}

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  }
}

function writeJsonAtomic(filePath: string, data: unknown, mode = 0o600) {
  ensureDataDir();
  const tmpPath = `${filePath}.${crypto.randomUUID()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), { encoding: 'utf8', mode });
  fs.renameSync(tmpPath, filePath);
}

function loadOrCreateVapidKeys(): VapidKeys {
  const envPublic = process.env.VAPID_PUBLIC_KEY?.trim();
  const envPrivate = process.env.VAPID_PRIVATE_KEY?.trim();

  if (envPublic && envPrivate) {
    return { publicKey: envPublic, privateKey: envPrivate };
  }

  try {
    if (fs.existsSync(VAPID_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(VAPID_FILE, 'utf8')) as Partial<VapidKeys>;
      if (typeof parsed.publicKey === 'string' && typeof parsed.privateKey === 'string') {
        return { publicKey: parsed.publicKey, privateKey: parsed.privateKey };
      }
    }
  } catch {
    // Regenerate if corrupt
  }

  const generated = webpush.generateVAPIDKeys();
  writeJsonAtomic(VAPID_FILE, generated, 0o600);
  return generated;
}

function loadSubscriptions(): Map<string, PushRecord> {
  const map = new Map<string, PushRecord>();
  try {
    if (fs.existsSync(SUBS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(SUBS_FILE, 'utf8')) as PushRecord[];
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item && item.subscription?.endpoint) {
            map.set(item.subscription.endpoint, item);
          }
        }
      }
    }
  } catch {
    // Start clean if file is corrupt
  }
  return map;
}

function saveSubscriptions(map: Map<string, PushRecord>) {
  writeJsonAtomic(SUBS_FILE, Array.from(map.values()), 0o600);
}

const REMINDER_PAYLOAD = JSON.stringify({
  title: '🌱 خذ نفساً عميقاً.. حان وقت الذكر',
  body: 'نوّر قلبك بورد القرآن، وأفضل الأذكار، خطوات بسيطة لأجرٍ وسكينة لا تنتهي.',
  icon: '/pwa-192x192.png',
  badge: '/pwa-192x192.png',
  tag: 'dalel-daily-reminder',
  url: '/',
});

const TEST_PAYLOAD = JSON.stringify({
  title: '✅ تم تفعيل الإشعارات بنجاح',
  body: 'ستصلك تنبيهات الورد القرآني والأذكار يومياً في موعدها حتى والتطبيق مغلق تماماً.',
  icon: '/pwa-192x192.png',
  badge: '/pwa-192x192.png',
  tag: 'dalel-test-reminder',
  url: '/',
});

async function startServer() {
  const vapidKeys = loadOrCreateVapidKeys();
  const vapidSubject = process.env.VAPID_SUBJECT?.trim() || 'mailto:notifications@dalel-alquran.app';

  webpush.setVapidDetails(vapidSubject, vapidKeys.publicKey, vapidKeys.privateKey);

  const subscriptions = loadSubscriptions();

  const app = express();
  app.use(express.json({ limit: '32kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/push/vapid-public-key', (_req, res) => {
    res.json({ publicKey: vapidKeys.publicKey });
  });

  app.post('/api/push/subscribe', (req, res) => {
    const validated = validatePushSubscriptionPayload(req.body);
    if ('error' in validated) {
      res.status(400).json({ error: validated.error });
      return;
    }

    const existing = subscriptions.get(validated.subscription.endpoint);
    const timeChanged = existing && existing.time !== validated.time;

    const record: PushRecord = {
      subscription: validated.subscription,
      enabled: validated.enabled,
      time: validated.time,
      timezone: validated.timezone,
      lastSentDate: timeChanged ? null : (existing?.lastSentDate ?? null),
      updatedAt: new Date().toISOString(),
    };

    subscriptions.set(validated.subscription.endpoint, record);
    saveSubscriptions(subscriptions);

    res.json({
      ok: true,
      enabled: record.enabled,
      time: record.time,
      timezone: record.timezone,
    });
  });

  app.post('/api/push/unsubscribe', (req, res) => {
    const endpoint = req.body?.endpoint;
    if (!isValidPushEndpoint(endpoint)) {
      res.status(400).json({ error: 'Invalid endpoint' });
      return;
    }

    if (subscriptions.has(endpoint)) {
      subscriptions.delete(endpoint);
      saveSubscriptions(subscriptions);
    }

    res.json({ ok: true });
  });

  app.post('/api/push/test', async (req, res) => {
    const validated = validatePushSubscriptionPayload({
      subscription: req.body?.subscription,
      enabled: true,
      time: '20:00',
      timezone: 'UTC',
    });

    const endpointOnly = req.body?.endpoint;
    const targetSub = validated.ok
      ? validated.subscription
      : isValidPushEndpoint(endpointOnly)
        ? subscriptions.get(endpointOnly)?.subscription
        : undefined;

    if (!targetSub) {
      res.status(400).json({ error: 'Valid push subscription is required' });
      return;
    }

    try {
      await webpush.sendNotification(targetSub, TEST_PAYLOAD, { TTL: 60 });
      res.json({ ok: true });
    } catch (err: unknown) {
      const statusCode = (err as { statusCode?: number })?.statusCode;
      if (statusCode === 404 || statusCode === 410) {
        subscriptions.delete(targetSub.endpoint);
        saveSubscriptions(subscriptions);
      }
      res.status(502).json({ error: 'Failed to deliver push notification' });
    }
  });

  app.use((err: unknown, req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (req.path.startsWith('/api/') && err instanceof SyntaxError) {
      res.status(400).json({ error: 'Invalid JSON request body' });
      return;
    }
    next(err);
  });

  let isDispatching = false;
  const dispatchDueReminders = async () => {
    if (isDispatching || subscriptions.size === 0) return;
    isDispatching = true;

    try {
      const now = new Date();
      let dirty = false;

      for (const [endpoint, record] of subscriptions.entries()) {
        const check = shouldSendPushNow(record, now);
        if (!check.send) continue;

        try {
          await webpush.sendNotification(record.subscription, REMINDER_PAYLOAD, {
            TTL: 3600,
          });
          record.lastSentDate = check.dateKey;
          record.updatedAt = new Date().toISOString();
          dirty = true;
        } catch (err: unknown) {
          const statusCode = (err as { statusCode?: number })?.statusCode;
          if (statusCode === 404 || statusCode === 410) {
            subscriptions.delete(endpoint);
            dirty = true;
          }
        }
      }

      if (dirty) {
        saveSubscriptions(subscriptions);
      }
    } finally {
      isDispatching = false;
    }
  };

  setInterval(() => {
    void dispatchDueReminders();
  }, 30_000);

  const httpServer = http.createServer(app);

  if (!IS_PROD) {
    const enableHmr = process.env.ENABLE_HMR === 'true';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: enableHmr ? { server: httpServer } : false,
        ws: enableHmr ? undefined : false,
      },
      plugins: enableHmr
        ? []
        : [
            {
              name: 'disable-vite-client-ws',
              enforce: 'post',
              transform(code, id) {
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
          ],
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.info(`Server running on http://0.0.0.0:${PORT}`);
    void dispatchDueReminders();
  });
}

void startServer();
