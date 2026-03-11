// backend/src/services/clipper.js
// Fix 2: Single-pass FFmpeg encode (cut+vertical+subtitles+music in one call)
// Fix 3: Parallel clip processing (all clips at once, capped at CONCURRENCY)

import path from 'path';
import fs from 'fs/promises';
import { fileURLToPath } from 'url';
import { db } from '../utils/db.js';
import { encodeClip, generateThumbnail, generateSRT } from './ffmpeg.js';
import { generateASSFromWords } from './captions.js';
import { uploadFile, clipKey, isR2Configured } from './r2.js';
import { TRACKS, autoSelectTrack } from './music.js';

const __dirname  = path.dirname(fileURLToPath(import.meta.url));
const CONCURRENCY = 3;
const MUSIC_DIR   = path.resolve(process.env.MUSIC_PATH ?? path.join(__dirname, '../../../music'));
const MUSIC_VOL   = parseFloat(process.env.MUSIC_VOLUME ?? '0.35');

export async function generateClips(
  videoPath,
  transcriptData,
  candidates,
  outputDir,
  jobId,
  userId,
  onProgress,
  captionStyle = 'classic',
  musicMood    = null,
) {
  const results    = [];
  const r2Enabled  = isR2Configured();
  let   doneCount  = 0;

  console.log(`[clipper] Processing ${candidates.length} clips — concurrency ${CONCURRENCY}, style: ${captionStyle}, music: ${musicMood ?? 'none'}`);

  // Pre-resolve music track (same mood for all clips, track varies by energy)
  // We resolve per-clip below so each gets best match

  // Process in batches of CONCURRENCY
  for (let i = 0; i < candidates.length; i += CONCURRENCY) {
    const batch = candidates.slice(i, i + CONCURRENCY);

    await Promise.all(batch.map(async (clip, batchIdx) => {
      const clipIdx = i + batchIdx;
      const slug    = `clip_${clipIdx + 1}_${Math.round(clip.start)}s`;

      const assPath   = path.join(outputDir, `${slug}.ass`);
      const srtPath   = path.join(outputDir, `${slug}.srt`);
      const finalPath = path.join(outputDir, `${slug}_final.mp4`);
      const thumbPath = path.join(outputDir, `${slug}_thumb.jpg`);
      const rawPath   = path.join(outputDir, `${slug}_raw.mp4`); // kept for DB compat

      try {
        // ── Subtitles ─────────────────────────────────────
        const clipWords = getWordsForClip(transcriptData.segments, clip.start, clip.end);
        let   subtitleFile = null;

        if (clipWords.length > 0) {
          if (captionStyle === 'classic') {
            await generateSRT(clipWords, srtPath, clip.start);
            // For single-pass we use ASS even for classic — convert to ASS
            await generateASSFromWords(clipWords, assPath, clip.start, 'classic');
          } else {
            await generateASSFromWords(clipWords, assPath, clip.start, captionStyle);
          }
          subtitleFile = assPath;
        }

        // ── Music track ───────────────────────────────────
        let musicFilePath = null;
        if (musicMood) {
          let track;
          if (musicMood === 'auto') {
            const breakdown = clip.score_breakdown ?? {};
            track = autoSelectTrack(clip.viral_score, breakdown);
          } else {
            const moodTracks = TRACKS.filter(t => t.mood === musicMood);
            track = moodTracks[Math.floor(Math.random() * moodTracks.length)];
          }
          if (track) {
            const mp3 = path.join(MUSIC_DIR, track.file);
            try { await fs.access(mp3); musicFilePath = mp3; }
            catch { console.warn(`[clipper] Music file missing: ${track.file} — skipping music`); }
          }
        }

        // ── SINGLE-PASS ENCODE ────────────────────────────
        // cut + vertical + subtitles + music all in one FFmpeg call
        await encodeClip({
          videoPath,
          startSec:   clip.start,
          endSec:     clip.end,
          assPath:    subtitleFile,
          musicPath:  musicFilePath,
          musicVol:   MUSIC_VOL,
          outputPath: finalPath,
        });

        // ── Thumbnail ─────────────────────────────────────
        await generateThumbnail(finalPath, thumbPath);

        // ── File size ─────────────────────────────────────
        const { size } = await fs.stat(finalPath);

        // ── Upload to R2 ──────────────────────────────────
        let r2VideoUrl = null, r2ThumbUrl = null, r2VideoKey = null, r2ThumbKey = null;
        if (r2Enabled) {
          try {
            r2VideoKey = clipKey(userId, jobId, `${slug}_final.mp4`);
            r2ThumbKey = clipKey(userId, jobId, `${slug}_thumb.jpg`);
            r2VideoUrl = await uploadFile(finalPath, r2VideoKey, 'video/mp4');
            r2ThumbUrl = await uploadFile(thumbPath, r2ThumbKey, 'image/jpeg');
            console.log(`[clipper] ✓ Uploaded ${slug} to R2`);
          } catch (r2Err) {
            console.error(`[clipper] R2 upload failed for ${slug}:`, r2Err.message);
          }
        }

        // ── Save to DB ────────────────────────────────────
        const { rows: [dbClip] } = await db.query(`
          INSERT INTO clips (
            job_id, user_id,
            start_seconds, end_seconds,
            viral_score, score_breakdown, highlight_reason,
            transcript_excerpt, word_timestamps,
            clip_path, clip_vertical_path, subtitle_path, thumbnail_path,
            r2_video_url, r2_thumb_url, r2_video_key, r2_thumb_key,
            file_size_bytes
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
          RETURNING id
        `, [
          jobId, userId,
          clip.start, clip.end,
          clip.viral_score, JSON.stringify(clip.score_breakdown),
          clip.highlight_reason, clip.transcript_excerpt,
          JSON.stringify(clip.word_timestamps),
          rawPath, finalPath, srtPath, thumbPath,
          r2VideoUrl, r2ThumbUrl, r2VideoKey, r2ThumbKey,
          size,
        ]);

        results.push({ id: dbClip.id, path: finalPath, r2Url: r2VideoUrl });
        doneCount++;
        onProgress?.(doneCount, candidates.length);
        console.log(`[clipper] ✓ Clip ${clipIdx + 1}/${candidates.length} done`);

      } catch (err) {
        console.error(`[clipper] ✗ Clip ${clipIdx + 1} failed:`, err.message);
        console.error(`[clipper] Stack:`, err.stack?.split('\n').slice(0,5).join('\n'));
        await db.query(
          `INSERT INTO processing_logs (job_id, step, message, level) VALUES ($1,'clip',$2,'error')`,
          [jobId, err.message.slice(0, 500)]
        );
      }
    }));
  }

  console.log(`[clipper] All done — ${results.length}/${candidates.length} clips succeeded`);
  return results;
}

function getWordsForClip(segments, startSec, endSec) {
  const words = [];
  for (const seg of segments) {
    if (seg.end < startSec || seg.start > endSec) continue;
    for (const word of (seg.words ?? [])) {
      if (word.start >= startSec && word.end <= endSec) words.push(word);
    }
  }
  return words;
}