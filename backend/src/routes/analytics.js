// backend/src/routes/analytics.js
import { Router } from 'express';
import { db } from '../utils/db.js';

export const analyticsRouter = Router();

// GET /api/analytics — all stats for the dashboard
analyticsRouter.get('/', async (req, res, next) => {
  try {
    const userId = req.user.id;

    // ── Overview counts ───────────────────────────────────
    const { rows: [overview] } = await db.query(`
      SELECT
        COUNT(DISTINCT j.id)::int                          AS total_jobs,
        COUNT(c.id)::int                                   AS total_clips,
        COALESCE(SUM(c.file_size_bytes), 0)::bigint        AS total_bytes,
        COALESCE(SUM(j.duration_seconds), 0)::int          AS total_source_seconds,
        COALESCE(SUM(c.end_seconds - c.start_seconds), 0)::int AS total_clip_seconds,
        COALESCE(AVG(c.viral_score), 0)::numeric(5,2)      AS avg_viral_score,
        COUNT(c.id) FILTER (WHERE c.is_favorite)::int      AS total_favorites
      FROM jobs j
      LEFT JOIN clips c ON c.job_id = j.id
      WHERE j.user_id = $1
    `, [userId]);

    // ── Clips per day (last 30 days) ──────────────────────
    const { rows: clipsPerDay } = await db.query(`
      SELECT
        DATE(c.created_at)::text AS date,
        COUNT(*)::int            AS count,
        ROUND(AVG(c.viral_score))::int AS avg_score
      FROM clips c
      JOIN jobs j ON j.id = c.job_id
      WHERE j.user_id = $1
        AND c.created_at >= NOW() - INTERVAL '30 days'
      GROUP BY DATE(c.created_at)
      ORDER BY DATE(c.created_at)
    `, [userId]);

    // ── Jobs per day (last 30 days) ───────────────────────
    const { rows: jobsPerDay } = await db.query(`
      SELECT
        DATE(created_at)::text AS date,
        COUNT(*)::int          AS count,
        COUNT(*) FILTER (WHERE status = 'done')::int    AS done,
        COUNT(*) FILTER (WHERE status = 'failed')::int  AS failed
      FROM jobs
      WHERE user_id = $1
        AND created_at >= NOW() - INTERVAL '30 days'
      GROUP BY DATE(created_at)
      ORDER BY DATE(created_at)
    `, [userId]);

    // ── Viral score distribution ──────────────────────────
    const { rows: scoreDistribution } = await db.query(`
      SELECT
        CASE
          WHEN viral_score >= 80 THEN 'Viral (80+)'
          WHEN viral_score >= 60 THEN 'Great (60-79)'
          WHEN viral_score >= 40 THEN 'Good (40-59)'
          ELSE 'Low (<40)'
        END AS bucket,
        COUNT(*)::int AS count
      FROM clips c
      JOIN jobs j ON j.id = c.job_id
      WHERE j.user_id = $1 AND viral_score IS NOT NULL
      GROUP BY bucket
      ORDER BY MIN(viral_score) DESC
    `, [userId]);

    // ── Caption style breakdown ───────────────────────────
    const { rows: styleBreakdown } = await db.query(`
      SELECT
        COALESCE(caption_style, 'classic') AS style,
        COUNT(*)::int AS count
      FROM jobs
      WHERE user_id = $1 AND status = 'done'
      GROUP BY caption_style
      ORDER BY count DESC
    `, [userId]);

    // ── Music mood breakdown ──────────────────────────────
    const { rows: musicBreakdown } = await db.query(`
      SELECT
        COALESCE(music_mood, 'none') AS mood,
        COUNT(*)::int AS count
      FROM jobs
      WHERE user_id = $1 AND status = 'done'
      GROUP BY music_mood
      ORDER BY count DESC
    `, [userId]);

    // ── Top 5 clips by viral score ────────────────────────
    const { rows: topClips } = await db.query(`
      SELECT
        c.id, c.viral_score, c.highlight_reason,
        c.start_seconds, c.end_seconds,
        c.thumbnail_path, c.r2_thumb_url, c.r2_video_url, c.clip_vertical_path,
        j.title AS job_title, j.id AS job_id
      FROM clips c
      JOIN jobs j ON j.id = c.job_id
      WHERE j.user_id = $1 AND c.viral_score IS NOT NULL
      ORDER BY c.viral_score DESC
      LIMIT 5
    `, [userId]);

    // ── Recent activity (last 5 jobs) ─────────────────────
    const { rows: recentJobs } = await db.query(`
      SELECT
        j.id, j.title, j.status, j.created_at,
        j.duration_seconds,
        COUNT(c.id)::int AS clip_count,
        ROUND(AVG(c.viral_score))::int AS avg_score
      FROM jobs j
      LEFT JOIN clips c ON c.job_id = j.id
      WHERE j.user_id = $1
      GROUP BY j.id
      ORDER BY j.created_at DESC
      LIMIT 5
    `, [userId]);

    res.json({
      overview,
      clipsPerDay,
      jobsPerDay,
      scoreDistribution,
      styleBreakdown,
      musicBreakdown,
      topClips,
      recentJobs,
    });
  } catch (err) { next(err); }
});