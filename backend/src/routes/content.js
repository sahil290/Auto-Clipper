// backend/src/routes/content.js
// POST /api/content/generate/:clipId — generate titles, captions, hashtags, hooks
// GET  /api/content/:clipId          — fetch previously generated content

import { Router } from 'express';
import { db } from '../utils/db.js';
import { generateClipContent } from '../services/contentGenerator.js';

export const contentRouter = Router();

// POST — generate (or regenerate) content for a clip
contentRouter.post('/generate/:clipId', async (req, res, next) => {
  try {
    const { rows: [clip] } = await db.query(
      `SELECT c.*, j.title AS job_title, j.user_id, j.duration_seconds
       FROM clips c JOIN jobs j ON j.id = c.job_id
       WHERE c.id = $1`,
      [req.params.clipId]
    );
    if (!clip)                        return res.status(404).json({ error: 'Clip not found' });
    if (clip.user_id !== req.user.id) return res.status(403).json({ error: 'Forbidden' });

    const content = await generateClipContent({
      title:             clip.job_title,
      highlightReason:   clip.highlight_reason,
      transcriptExcerpt: clip.transcript_excerpt,
      viralScore:        clip.viral_score,
      duration:          clip.end_seconds - clip.start_seconds,
    });

    // Cache generated content on the clip row
    await db.query(
      `UPDATE clips SET generated_content = $1 WHERE id = $2`,
      [JSON.stringify(content), clip.id]
    );

    res.json(content);
  } catch (err) { next(err); }
});

// GET — return cached content (fast, no API call)
contentRouter.get('/:clipId', async (req, res, next) => {
  try {
    const { rows: [clip] } = await db.query(
      `SELECT c.generated_content, j.user_id
       FROM clips c JOIN jobs j ON j.id = c.job_id
       WHERE c.id = $1`,
      [req.params.clipId]
    );
    if (!clip)                        return res.status(404).json({ error: 'Clip not found' });
    if (clip.user_id !== req.user.id) return res.status(403).json({ error: 'Forbidden' });
    if (!clip.generated_content)      return res.json(null);

    const content = typeof clip.generated_content === 'string'
      ? JSON.parse(clip.generated_content)
      : clip.generated_content;

    res.json(content);
  } catch (err) { next(err); }
});