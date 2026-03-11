// backend/src/app.js
// ============================================================
// Auto Clipper - Express API Server
// ============================================================

// Load .env FIRST — before any other imports read process.env
import 'dotenv/config';

import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { rateLimit } from 'express-rate-limit';
import path from 'path';
import { fileURLToPath } from 'url';

import { jobsRouter }    from './routes/jobs.js';
import { clipsRouter }   from './routes/clips.js';
import { authRouter }    from './routes/auth.js';
import { uploadsRouter } from './routes/uploads.js';
import { captionsRouter }  from './routes/captions.js';
import { instagramRouter } from './routes/instagram.js';
import { musicRouter }     from './routes/music.js';
import { analyticsRouter } from './routes/analytics.js';
import { contentRouter }   from './routes/content.js';
import { errorHandler }  from './middleware/errorHandler.js';
import { authenticate }  from './middleware/auth.js';
import { initQueues }    from './workers/queues.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();

// ── Security & Middleware ──────────────────────────────────
app.use(helmet());
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  credentials: true,
}));
app.use(morgan('dev'));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(rateLimit({ windowMs: 15 * 60 * 1000, max: 200 }));

// Static file serving for clips
// process.cwd() = backend/ directory (where you run npm start)
const storagePath = process.env.STORAGE_PATH
  ? path.resolve(process.env.STORAGE_PATH, 'outputs')
  : path.resolve(process.cwd(), 'storage', 'outputs');

console.log(`📁 Serving static files from: ${storagePath}`);
app.use('/outputs', express.static(storagePath));

// ── Routes ────────────────────────────────────────────────
app.use('/api/auth',     authRouter);
app.use('/api/jobs',     authenticate, jobsRouter);
app.use('/api/clips',    authenticate, clipsRouter);
app.use('/api/uploads',  authenticate, uploadsRouter);
app.use('/api/captions',   authenticate, captionsRouter);
app.use('/api/instagram',  authenticate, instagramRouter);
app.use('/api/music',      authenticate, musicRouter);
app.use('/api/analytics',  authenticate, analyticsRouter);
app.use('/api/content',    authenticate, contentRouter);

app.get('/health', (_req, res) => res.json({ status: 'ok', ts: new Date() }));

// 404 handler
app.use((_req, res) => res.status(404).json({ error: 'Route not found' }));

// ── Error Handler ─────────────────────────────────────────
app.use(errorHandler);

// ── Boot ──────────────────────────────────────────────────
const PORT = process.env.PORT || 4000;

async function start() {
  // Validate required env vars before starting
  const required = ['DATABASE_URL', 'JWT_SECRET'];
  const missing  = required.filter(k => !process.env[k]);
  if (missing.length) {
    console.error(`❌ Missing required env vars: ${missing.join(', ')}`);
    console.error('   Copy .env.example to .env and fill in the values.');
    process.exit(1);
  }

  try {
    // Queue init (Redis) — non-fatal if Redis is not yet ready
    try {
      await initQueues();
    } catch (err) {
      console.warn('⚠️  Redis not available — job queueing disabled until Redis is up:', err.message);
    }

    // NOTE: Workers run in a SEPARATE process (standalone.js / Dockerfile.worker)
    // The API server does NOT start workers — this prevents heavy deps from crashing the API.

    app.listen(PORT, () => {
      console.log(`🚀 Auto Clipper API running → http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error('Failed to start server:', err);
    process.exit(1);
  }
}

start();
export default app;