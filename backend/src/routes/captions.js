// backend/src/routes/captions.js
import { Router } from 'express';
import path from 'path';
import fs from 'fs/promises';
import { db } from '../utils/db.js';
import { burnASS, generateThumbnail } from '../services/ffmpeg.js';
import { generateCaptionFile } from '../services/captions.js';

export const captionsRouter = Router();

const VALID_STYLES = ['karaoke', 'classic'];

// Track in-progress jobs: clipId → { status, error }
const inProgress = new Map();

// POST /api/captions/:clipId/apply — kick off async re-encode
captionsRouter.post('/:clipId/apply', async (req, res, next) => {
  try {
    const { clipId } = req.params;
    const { style = 'karaoke' } = req.body;

    if (!VALID_STYLES.includes(style)) {
      return res.status(400).json({ error: `Invalid style. Choose: ${VALID_STYLES.join(', ')}` });
    }

    // Already processing?
    if (inProgress.get(clipId)?.status === 'processing') {
      return res.json({ status: 'processing' });
    }

    // Fetch clip + job info
    const { rows: [clip] } = await db.query(
      `SELECT c.*, j.user_id FROM clips c JOIN jobs j ON j.id = c.job_id WHERE c.id = $1`,
      [clipId]
    );
    if (!clip)                        return res.status(404).json({ error: 'Clip not found' });
    if (clip.user_id !== req.user.id) return res.status(403).json({ error: 'Forbidden' });

    // Word timestamps
    let wordTimestamps = [];
    if (clip.word_timestamps) {
      wordTimestamps = typeof clip.word_timestamps === 'string'
        ? JSON.parse(clip.word_timestamps)
        : clip.word_timestamps;
    }
    if (!wordTimestamps.length) {
      return res.status(400).json({ error: 'No word timestamps for this clip.' });
    }

    // Resolve absolute paths
    const rawPath      = path.resolve(clip.clip_path);
    const dir          = path.dirname(rawPath);
    const base         = path.basename(rawPath, '_raw.mp4');
    const verticalPath = path.join(dir, `${base}_vertical.mp4`);
    const assPath      = path.join(dir, `${base}_${style}.ass`);
    const newFinalPath = path.join(dir, `${base}_${style}_final.mp4`);
    const newThumbPath = path.join(dir, `${base}_${style}_thumb.jpg`);

    // Verify vertical source exists
    try { await fs.access(verticalPath); }
    catch {
      return res.status(404).json({ error: `Vertical source file not found: ${verticalPath}` });
    }

    // Mark as processing and respond immediately
    inProgress.set(clipId, { status: 'processing' });
    res.json({ status: 'processing' });

    // Run encoding in background (don't await)
    (async () => {
      try {
        console.log(`[captions] Starting ${style} encode for clip ${clipId}`);
        await generateCaptionFile(style, wordTimestamps, assPath, Number(clip.start_seconds));
        await burnASS(verticalPath, assPath, newFinalPath);
        await generateThumbnail(newFinalPath, newThumbPath);

        await db.query(
          `UPDATE clips SET clip_vertical_path = $1, thumbnail_path = $2 WHERE id = $3`,
          [newFinalPath, newThumbPath, clipId]
        );

        inProgress.set(clipId, {
          status: 'done',
          clip_vertical_path: newFinalPath,
          thumbnail_path: newThumbPath,
        });
        console.log(`[captions] Done encoding ${style} for clip ${clipId}`);
      } catch (err) {
        console.error(`[captions] Failed for clip ${clipId}:`, err.message);
        inProgress.set(clipId, { status: 'failed', error: err.message });
      }
    })();

  } catch (err) {
    next(err);
  }
});

// GET /api/captions/:clipId/status — poll for completion
captionsRouter.get('/:clipId/status', async (req, res) => {
  const { clipId } = req.params;
  const state = inProgress.get(clipId);

  if (!state) return res.json({ status: 'idle' });

  if (state.status === 'done') {
    // Clean up after reporting done
    inProgress.delete(clipId);
    return res.json({
      status: 'done',
      clip_vertical_path: state.clip_vertical_path,
      thumbnail_path:     state.thumbnail_path,
    });
  }

  res.json({ status: state.status, error: state.error });
});