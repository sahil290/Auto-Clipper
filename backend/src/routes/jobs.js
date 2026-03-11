// backend/src/routes/jobs.js
// ============================================================
// Jobs Router — create, list, status, delete
// ============================================================

import { Router } from 'express';
import { z } from 'zod';
import { db } from '../utils/db.js';
import { videoQueue } from '../workers/queues.js';
import { validateBody } from '../middleware/validate.js';

export const jobsRouter = Router();

// ── Schema Validation ─────────────────────────────────────
const createJobSchema = z.object({
  source_type:   z.enum(['youtube', 'upload']),
  source_url:    z.string().url().optional(),
  upload_id:     z.string().uuid().optional(),
  language:      z.string().length(2).default('en'),
  clip_count:    z.number().int().min(1).max(10).default(5),
  caption_style: z.string().default('classic'),
  music_mood:    z.string().nullable().default('auto'),
}).refine(d => d.source_type === 'youtube' ? !!d.source_url : !!d.upload_id, {
  message: 'youtube jobs require source_url; upload jobs require upload_id',
});

// POST /api/jobs — Submit a new video for processing
jobsRouter.post('/', validateBody(createJobSchema), async (req, res, next) => {
  try {
    const { source_type, source_url, upload_id, language, clip_count, caption_style, music_mood } = req.body;
    const userId = req.user.id;

    // Free-tier guard: limit to 3 active jobs per user
    const { rows: active } = await db.query(
      `SELECT count(*) FROM jobs WHERE user_id = $1 AND status NOT IN ('done','failed')`,
      [userId]
    );
    if (parseInt(active[0].count) >= 3) {
      return res.status(429).json({ error: 'Max 3 concurrent jobs on free plan' });
    }

    // Insert job record
    const { rows: [job] } = await db.query(`
      INSERT INTO jobs (user_id, source_type, source_url, language, status)
      VALUES ($1, $2, $3, $4, 'pending')
      RETURNING *
    `, [userId, source_type, source_url ?? null, language]);

    // Enqueue with BullMQ
    const bullJob = await videoQueue.add('process-video', {
      jobId: job.id,
      userId,
      source_type,
      source_url,
      upload_id,
      language,
      clip_count,
      caption_style,
      music_mood,
    }, {
      attempts: 2,
      backoff: { type: 'exponential', delay: 5000 },
      removeOnComplete: { count: 50 },
      removeOnFail: { count: 20 },
    });

    // Save BullMQ job reference
    await db.query(`UPDATE jobs SET bull_job_id = $1 WHERE id = $2`, [bullJob.id, job.id]);

    res.status(201).json({ job_id: job.id, bull_job_id: bullJob.id, status: 'pending' });
  } catch (err) {
    next(err);
  }
});

// GET /api/jobs — List user's jobs (paginated)
jobsRouter.get('/', async (req, res, next) => {
  try {
    const limit = Math.min(parseInt(req.query.limit ?? 20), 50);
    const offset = parseInt(req.query.offset ?? 0);

    const { rows } = await db.query(`
      SELECT j.*, COUNT(c.id)::int AS clip_count
      FROM jobs j
      LEFT JOIN clips c ON c.job_id = j.id
      WHERE j.user_id = $1
      GROUP BY j.id
      ORDER BY j.created_at DESC
      LIMIT $2 OFFSET $3
    `, [req.user.id, limit, offset]);

    res.json({ jobs: rows, limit, offset });
  } catch (err) {
    next(err);
  }
});

// GET /api/jobs/:id — Get single job + its clips
jobsRouter.get('/:id', async (req, res, next) => {
  try {
    const { rows: [job] } = await db.query(
      `SELECT * FROM jobs WHERE id = $1 AND user_id = $2`,
      [req.params.id, req.user.id]
    );
    if (!job) return res.status(404).json({ error: 'Job not found' });

    const { rows: clips } = await db.query(
      `SELECT * FROM clips WHERE job_id = $1 ORDER BY viral_score DESC NULLS LAST`,
      [job.id]
    );

    res.json({ ...job, clips });
  } catch (err) {
    // PostgreSQL throws "invalid input syntax for type uuid" if param isn't a valid UUID
    if (err.code === '22P02') return res.status(404).json({ error: 'Job not found' });
    next(err);
  }
});

// GET /api/jobs/:id/status — Lightweight polling endpoint
jobsRouter.get('/:id/status', async (req, res, next) => {
  try {
    const { rows: [job] } = await db.query(
      `SELECT id, status, progress, error_message FROM jobs WHERE id = $1 AND user_id = $2`,
      [req.params.id, req.user.id]
    );
    if (!job) return res.status(404).json({ error: 'Not found' });
    res.json(job);
  } catch (err) {
    next(err);
  }
});

// DELETE /api/jobs/:id — Remove job, clips, and files from disk + R2
jobsRouter.delete('/:id', async (req, res, next) => {
  try {
    const { rows: [job] } = await db.query(
      `SELECT * FROM jobs WHERE id = $1 AND user_id = $2`,
      [req.params.id, req.user.id]
    );
    if (!job) return res.status(404).json({ error: 'Not found' });

    // Delete R2 files (non-fatal)
    try {
      const { deleteJobFiles, isR2Configured } = await import('../services/r2.js');
      if (isR2Configured()) {
        await deleteJobFiles(job.user_id, job.id);
      }
    } catch (r2Err) {
      console.warn('[jobs] R2 cleanup failed (non-fatal):', r2Err.message);
    }

    // Delete local files (non-fatal)
    try {
      const { default: fs } = await import('fs/promises');
      const { default: path } = await import('path');
      const STORAGE_BASE = process.env.STORAGE_PATH ?? path.resolve('./storage');
      await fs.rm(path.join(STORAGE_BASE, 'jobs',    job.id),           { recursive: true, force: true });
      await fs.rm(path.join(STORAGE_BASE, 'outputs', job.user_id, job.id), { recursive: true, force: true });
    } catch (fsErr) {
      console.warn('[jobs] File cleanup failed (non-fatal):', fsErr.message);
    }

    // Delete from DB
    await db.query(`DELETE FROM jobs WHERE id = $1`, [job.id]);
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});