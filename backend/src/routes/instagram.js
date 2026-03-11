// backend/src/routes/instagram.js
import { Router } from 'express';
import { db } from '../utils/db.js';
import {
  generateCaption,
  scheduleReel,
  postReelNow,
  isInstagramConfigured,
} from '../services/instagram.js';

export const instagramRouter = Router();

// GET /api/instagram/status — check if configured
instagramRouter.get('/status', (req, res) => {
  res.json({ configured: isInstagramConfigured() });
});

// POST /api/instagram/caption/:clipId — generate AI caption
instagramRouter.post('/caption/:clipId', async (req, res, next) => {
  try {
    const { rows: [clip] } = await db.query(
      `SELECT c.*, j.title, j.user_id FROM clips c JOIN jobs j ON j.id = c.job_id WHERE c.id = $1`,
      [req.params.clipId]
    );
    if (!clip)                        return res.status(404).json({ error: 'Clip not found' });
    if (clip.user_id !== req.user.id) return res.status(403).json({ error: 'Forbidden' });

    if (!process.env.ANTHROPIC_API_KEY) {
      // Fallback caption if no Claude API key
      return res.json({
        caption: `${clip.highlight_reason || 'Amazing highlight'} 🔥\n\n#sports #highlights #reels #viral #football #fyp #trending #shorts #clip #amazing`,
      });
    }

    const caption = await generateCaption({
      title:             clip.title,
      highlightReason:   clip.highlight_reason,
      transcriptExcerpt: clip.transcript_excerpt,
    });

    res.json({ caption });
  } catch (err) { next(err); }
});

// POST /api/instagram/post/:clipId — post or schedule a reel
instagramRouter.post('/post/:clipId', async (req, res, next) => {
  try {
    if (!isInstagramConfigured()) {
      return res.status(400).json({ error: 'Instagram not configured' });
    }

    const { caption, scheduledAt } = req.body; // scheduledAt = ISO string or null

    const { rows: [clip] } = await db.query(
      `SELECT c.*, j.user_id FROM clips c JOIN jobs j ON j.id = c.job_id WHERE c.id = $1`,
      [req.params.clipId]
    );
    if (!clip)                        return res.status(404).json({ error: 'Clip not found' });
    if (clip.user_id !== req.user.id) return res.status(403).json({ error: 'Forbidden' });

    // Must have R2 URL — Instagram can't access local files
    const videoUrl = clip.r2_video_url;
    if (!videoUrl) {
      return res.status(400).json({
        error: 'Clip must be uploaded to R2 first. Make sure R2 is configured and reprocess the video.',
      });
    }

    let result;
    if (scheduledAt) {
      const scheduleTime = new Date(scheduledAt).getTime();
      const minTime = Date.now() + 10 * 60 * 1000;      // min 10 min from now
      const maxTime = Date.now() + 75 * 24 * 60 * 60 * 1000; // max 75 days

      if (scheduleTime < minTime) {
        return res.status(400).json({ error: 'Schedule time must be at least 10 minutes from now' });
      }
      if (scheduleTime > maxTime) {
        return res.status(400).json({ error: 'Schedule time must be within 75 days' });
      }

      result = await scheduleReel({ videoUrl, caption, scheduleTime });

      // Save to DB
      await db.query(`
        UPDATE clips SET
          ig_container_id = $1,
          ig_status       = 'scheduled',
          ig_scheduled_at = $2,
          ig_caption      = $3
        WHERE id = $4
      `, [result.containerId, scheduledAt, caption, clip.id]);

      res.json({ status: 'scheduled', scheduledAt, containerId: result.containerId });
    } else {
      // Post immediately (async)
      await db.query(`
        UPDATE clips SET ig_status = 'posting', ig_caption = $1 WHERE id = $2
      `, [caption, clip.id]);

      res.json({ status: 'posting' });

      // Run in background
      (async () => {
        try {
          const { mediaId, permalink } = await postReelNow({ videoUrl, caption });
          await db.query(`
            UPDATE clips SET
              ig_media_id  = $1,
              ig_permalink = $2,
              ig_status    = 'posted',
              ig_posted_at = NOW()
            WHERE id = $3
          `, [mediaId, permalink, clip.id]);
          console.log(`[instagram] Posted clip ${clip.id}: ${permalink}`);
        } catch (err) {
          await db.query(
            `UPDATE clips SET ig_status = 'failed', ig_error = $1 WHERE id = $2`,
            [err.message, clip.id]
          );
          console.error(`[instagram] Post failed for clip ${clip.id}:`, err.message);
        }
      })();
    }
  } catch (err) { next(err); }
});

// GET /api/instagram/post-status/:clipId — poll posting status
instagramRouter.get('/post-status/:clipId', async (req, res, next) => {
  try {
    const { rows: [clip] } = await db.query(
      `SELECT c.ig_status, c.ig_permalink, c.ig_error, c.ig_scheduled_at, j.user_id
       FROM clips c JOIN jobs j ON j.id = c.job_id WHERE c.id = $1`,
      [req.params.clipId]
    );
    if (!clip)                        return res.status(404).json({ error: 'Not found' });
    if (clip.user_id !== req.user.id) return res.status(403).json({ error: 'Forbidden' });

    res.json({
      status:      clip.ig_status,
      permalink:   clip.ig_permalink,
      error:       clip.ig_error,
      scheduledAt: clip.ig_scheduled_at,
    });
  } catch (err) { next(err); }
});