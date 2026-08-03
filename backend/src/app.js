import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load environment variables FIRST with explicit path
dotenv.config({ path: path.join(__dirname, '../.env') });

// Route imports
import authRoutes from './routes/authRoutes.js';
import crudRoutes from './routes/crudRoutes.js';
import settingsRoutes from './routes/settingsRoutes.js';
import downloadRoutes from './routes/downloadRoutes.js';
import { closePool, testConnection } from './config/database.js';
import { getFast2SmsConfigStatus } from './services/fast2sms.js';

const app = express();

/**
 * Same host can appear as http://localhost:PORT or http://www.localhost:PORT —
 * browsers treat those as different origins, so mirror both whenever either is configured.
 */
function expandLocalhostOriginVariants(origins) {
  const out = new Set(origins);
  for (const o of origins) {
    try {
      const u = new URL(o);
      const isLocalhost = u.hostname === 'localhost';
      const isWwwLocalhost = u.hostname === 'www.localhost';
      if (isLocalhost) {
        const alt = `${u.protocol}//www.localhost${u.port ? `:${u.port}` : ''}`;
        out.add(alt);
      }
      if (isWwwLocalhost) {
        const alt = `${u.protocol}//localhost${u.port ? `:${u.port}` : ''}`;
        out.add(alt);
      }
    } catch {
      // ignore malformed entries
    }
  }
  return [...out];
}

function getAllowedCorsOrigins() {
  const raw = process.env.FRONTEND_URL || 'http://localhost:3000';
  const parsed = raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return expandLocalhostOriginVariants(parsed);
}

// CORS configuration (reflect exact Origin when allowed; supports www.localhost vs localhost)
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) {
        callback(null, true); // Tools / same-machine requests without Origin header
        return;
      }
      const allowed = getAllowedCorsOrigins();
      if (allowed.includes(origin)) {
        callback(null, origin);
        return;
      }
      callback(null, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'x-auth-token'],
  })
);

// Middleware
// Increase body size to support up to 1000-row bulk lead uploads.
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true, limit: '5mb' }));
app.use(cookieParser());

// ERP PDF downloads (generate on demand) — must be before static /download
app.use('/download', downloadRoutes);

const uploadsDir = path.join(__dirname, '../uploads');
fs.mkdirSync(uploadsDir, { recursive: true });
fs.mkdirSync(path.join(uploadsDir, 'logos'), { recursive: true });

// Static files for uploads
app.use('/uploads', express.static(uploadsDir));

// API Routes — settings before CRUD so /setting/upload/:key is not captured by /:entity/upload/:id
app.use('/api', authRoutes);
app.use('/api', settingsRoutes);
app.use('/api', crudRoutes);

// Health check
app.get('/api/health', (req, res) => {
  res.json({ success: true, message: 'Server is running' });
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error('Error:', err);
  res.status(err.status || 500).json({
    success: false,
    message: err.message || 'Internal Server Error',
    error: process.env.NODE_ENV === 'development' ? err.stack : undefined
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: 'Route not found'
  });
});

const PORT = Number(process.env.PORT) || 8888;
const MAX_LISTEN_RETRIES = 5;
const RETRY_DELAY_MS = 400;

let server = null;
let shuttingDown = false;

async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`${signal}: closing HTTP server and database pool...`);

  if (server) {
    await new Promise((resolve) => {
      server.close(() => resolve());
    });
  }

  await closePool();
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('exit', () => {
  // Best-effort pool close when node --watch restarts the process
  if (globalThis.__propioxDbPool) {
    globalThis.__propioxDbPool.end().catch(() => {});
  }
});

async function startServer(attempt = 0) {
  const dbReady = await testConnection();
  if (!dbReady) {
    console.error(
      '\nServer NOT started — database unavailable.\n' +
        '  1. Press Ctrl+C in every backend terminal (stop npm run dev)\n' +
        '  2. Wait 60 seconds\n' +
        '  3. Run: npm run db:recover   (or npm run db:cleanup)\n' +
        '  4. If still failing: reboot the RDS instance in AWS Console\n' +
        '  5. Start ONE backend: npm run dev\n'
    );
    process.exit(1);
  }

  server = app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
    console.log(`API available at http://localhost:${PORT}/api/`);
    const sms = getFast2SmsConfigStatus();
    if (sms.configured) {
      const routeLabel =
        sms.activeRoute === 'dlt'
          ? `DLT OTP ${sms.dltTemplateId}${sms.senderId ? ` (sender ${sms.senderId})` : ''}`
          : sms.activeRoute === 'quick'
            ? 'Quick SMS (no DLT template required)'
            : sms.activeRoute;
      console.log(`Fast2SMS: configured — ${routeLabel}`);
    } else {
      console.warn('Fast2SMS: FAST2SMS_API_KEY not set — OTP SMS will not be sent to real numbers');
    }
  });

  server.on('error', (error) => {
    if (error.code === 'EADDRINUSE' && attempt < MAX_LISTEN_RETRIES) {
      const nextAttempt = attempt + 1;
      console.warn(
        `Port ${PORT} is busy during restart. Retrying (${nextAttempt}/${MAX_LISTEN_RETRIES})...`
      );
      setTimeout(() => startServer(nextAttempt), RETRY_DELAY_MS);
      return;
    }

    if (error.code === 'EADDRINUSE') {
      console.error(
        `Port ${PORT} is already in use. Stop the other backend process or change PORT in backend/.env`
      );
    } else {
      console.error('Server start error:', error);
    }

    process.exit(1);
  });
}

startServer();

export default app;
