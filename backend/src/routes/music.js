// backend/src/routes/music.js
// Apply background music to existing clips (async re-encode)

import { Router } from 'express';
import path from 'path';
import fs from 'fs/promises';
import { db } from '../utils/db.js';
import { TRACKS, mixMusicIntoClip, getAvailableTracks, downloadAllTracks, autoSelectTrack } from '../services/music.js';
import { generateThumbnail } from '../services/ffmpeg.js';

export const musicRouter = Router();

// In-memory progress tracker
const inProgress = new Map();

// GET /api/music/tracks — list available tracks
musicRouter.get('/tracks', async (req, res, next) => {
  try {
    const tracks = await getAvailableTracks();
    res.json({ tracks });
  } catch (err) { next(err); }
});

// POST /api/music/download — download all tracks (run once on setup)
musicRouter.post('/download', async (req, res, next) => {
  try {
    res.json({ status: 'downloading' });
    downloadAllTracks().catch(err => console.error('[music] Download failed:', err));
  } catch (err) { next(err); }
});

// POST /api/music/:clipId/apply — mix music into a clip
musicRouter.post('/:clipId/apply', async (req, res, next) => {
  try {
    const { clipId } = req.params;
    const { trackId } = req.body;

    if (inProgress.get(clipId)?.status === 'processing') {
      return res.json({ status: 'processing' });
    }

    // Fetch clip
    const { rows: [clip] } = await db.query(
      `SELECT c.*, j.user_id FROM clips c JOIN jobs j ON j.id = c.job_id WHERE c.id = $1`,
      [clipId]
    );
    if (!clip)                        return res.status(404).json({ error: 'Clip not found' });
    if (clip.user_id !== req.user.id) return res.status(403).json({ error: 'Forbidden' });

    // Resolve which track to use
    const scoreBreakdown = clip.score_breakdown
      ? (typeof clip.score_breakdown === 'string' ? JSON.parse(clip.score_breakdown) : clip.score_breakdown)
      : {};

    const track = trackId
      ? TRACKS.find(t => t.id === trackId)
      : autoSelectTrack(clip.viral_score, scoreBreakdown);

    if (!track) return res.status(400).json({ error: 'Invalid track ID' });

    // Source video — use the final subtitled clip
    const sourcePath = path.resolve(clip.clip_vertical_path);
    try { await fs.access(sourcePath); }
    catch { return res.status(404).json({ error: 'Source clip file not found on disk' }); }

    // Output path
    const dir         = path.dirname(sourcePath);
    const base        = path.basename(sourcePath, '.mp4').replace(/_music.*$/, ''); // strip old music suffix
    const outputPath  = path.join(dir, `${base}_music_${track.id}.mp4`);
    const thumbPath   = path.join(dir, `${base}_music_${track.id}_thumb.jpg`);

    // Respond immediately
    inProgress.set(clipId, { status: 'processing', trackId: track.id, trackName: track.name });
    res.json({ status: 'processing', trackId: track.id, trackName: track.name });

    // Run in background
    (async () => {
      try {
        await mixMusicIntoClip(sourcePath, track.id, outputPath);
        await generateThumbnail(outputPath, thumbPath);

        await db.query(
          `UPDATE clips SET clip_vertical_path = $1, thumbnail_path = $2, music_track_id = $3 WHERE id = $4`,
          [outputPath, thumbPath, track.id, clipId]
        );

        inProgress.set(clipId, {
          status:             'done',
          trackId:            track.id,
          trackName:          track.name,
          clip_vertical_path: outputPath,
          thumbnail_path:     thumbPath,
        });
        console.log(`[music] Done for clip ${clipId}: ${track.name}`);
      } catch (err) {
        console.error(`[music] Failed for clip ${clipId}:`, err.message);
        inProgress.set(clipId, { status: 'failed', error: err.message });
      }
    })();

  } catch (err) { next(err); }
});

// GET /api/music/:clipId/status — poll for completion
musicRouter.get('/:clipId/status', async (req, res) => {
  const state = inProgress.get(req.params.clipId);
  if (!state) return res.json({ status: 'idle' });

  if (state.status === 'done') {
    inProgress.delete(req.params.clipId);
    return res.json({
      status:             'done',
      trackId:            state.trackId,
      trackName:          state.trackName,
      clip_vertical_path: state.clip_vertical_path,
      thumbnail_path:     state.thumbnail_path,
    });
  }

  res.json({ status: state.status, error: state.error, trackName: state.trackName });
});