// backend/src/workers/videoWorker.js
import 'dotenv/config';
import { Worker } from 'bullmq';
import path from 'path';
import fs from 'fs/promises';
import { execa } from 'execa';
import { db } from '../utils/db.js';
import { redisConnection } from './queues.js';
import { downloadVideo } from '../services/downloader.js';
import { extractAudio, transcodeToH264IfNeeded } from '../services/ffmpeg.js';
import { transcribeAudio } from '../services/whisper.js';
import { analyzeTranscript } from '../services/analyzer.js';
import { generateClips } from '../services/clipper.js';
import { sendClipsReadyEmail } from '../services/mailer.js';
import { autoSelectTrack, mixMusicIntoClip, TRACKS } from '../services/music.js';
import { log } from '../utils/logger.js';

const STORAGE_BASE = process.env.STORAGE_PATH ?? path.resolve('./storage');

// ── Resolved binary paths (hardcoded Windows defaults) ────
const FFMPEG  = process.env.FFMPEG_PATH  || (process.platform === 'win32' ? 'C:\\ffmpeg\\bin\\ffmpeg.exe'  : 'ffmpeg');
const FFPROBE = process.env.FFPROBE_PATH || (process.platform === 'win32' ? 'C:\\ffmpeg\\bin\\ffprobe.exe' : 'ffprobe');
const EXEC    = { windowsHide: true, env: { ...process.env } };

// ── Helpers ───────────────────────────────────────────────
async function setStatus(jobId, status, progress = null, error = null) {
  const fields = ['status = $1'];
  const values = [status];
  let idx = 2;
  if (progress !== null) { fields.push(`progress = $${idx++}`); values.push(progress); }
  if (error   !== null)  { fields.push(`error_message = $${idx++}`); values.push(error); }
  values.push(jobId);
  await db.query(`UPDATE jobs SET ${fields.join(', ')} WHERE id = $${idx}`, values);
}

async function addLog(jobId, step, message, level = 'info', metadata = null) {
  await db.query(
    `INSERT INTO processing_logs (job_id, step, message, level, metadata) VALUES ($1,$2,$3,$4,$5)`,
    [jobId, step, message, level, metadata ? JSON.stringify(metadata) : null]
  );
  log[level]?.(`[${jobId}] [${step}] ${message}`) ?? log.info(`[${jobId}] [${step}] ${message}`);
}

// ── Probe video with hardcoded ffprobe path ───────────────
async function probeVideo(videoPath) {
  log.info(`[probe] Using ffprobe: ${FFPROBE}`);
  log.info(`[probe] Probing: ${videoPath}`);

  const { stdout } = await execa(FFPROBE, [
    '-v', 'quiet',
    '-print_format', 'json',
    '-show_format',
    videoPath,        // execa handles escaping — NO manual quotes
  ], EXEC);

  const meta = JSON.parse(stdout);
  return {
    title:    meta.format.tags?.title ?? path.basename(videoPath, path.extname(videoPath)),
    duration: Math.round(parseFloat(meta.format.duration ?? '0')),
  };
}

// ── Find the actual video file yt-dlp created ─────────────
// yt-dlp may save as source.f399.mp4 if merger (ffmpeg) failed,
// or as source.mp4 if merger succeeded. We find it and merge manually if needed.
async function resolveVideoFile(workDir) {
  const files = await fs.readdir(workDir);
  const videoExts = ['.mp4', '.webm', '.mkv', '.avi', '.m4a'];

  // Look for already-merged source.mp4 first
  if (files.includes('source.mp4')) {
    return path.join(workDir, 'source.mp4');
  }

  // Find video stream file (e.g. source.f399.mp4)
  const videoStream = files.find(f =>
    f.startsWith('source.f') && f.endsWith('.mp4')
  );
  // Find audio stream file (e.g. source.f140.m4a)
  const audioStream = files.find(f =>
    f.startsWith('source.f') && (f.endsWith('.m4a') || f.endsWith('.webm'))
  );

  if (videoStream && audioStream) {
    log.info(`[merge] Merging ${videoStream} + ${audioStream} → source.mp4`);
    const outputMp4 = path.join(workDir, 'source.mp4');
    await execa(FFMPEG, [
      '-i', path.join(workDir, videoStream),
      '-i', path.join(workDir, audioStream),
      '-c:v', 'copy',
      '-c:a', 'aac',
      '-y', outputMp4,
    ], EXEC);
    // Clean up stream files
    await fs.rm(path.join(workDir, videoStream), { force: true });
    await fs.rm(path.join(workDir, audioStream), { force: true });
    return outputMp4;
  }

  if (videoStream) {
    // Video only, rename it
    const outputMp4 = path.join(workDir, 'source.mp4');
    await fs.rename(path.join(workDir, videoStream), outputMp4);
    return outputMp4;
  }

  // Try any video file as last resort
  const anyVideo = files.find(f => videoExts.includes(path.extname(f).toLowerCase()));
  if (anyVideo) return path.join(workDir, anyVideo);

  throw new Error('No video file found in ' + workDir);
}

// ── Main pipeline ─────────────────────────────────────────
async function processVideo(bullJob) {
  const { jobId, userId, source_type, source_url, upload_id, language = 'en', clip_count = 5, caption_style = 'classic', music_mood = null } = bullJob.data;
  const workDir = path.join(STORAGE_BASE, 'jobs', jobId);
  await fs.mkdir(workDir, { recursive: true });

  try {
    // ── STEP 1: Download ───────────────────────────────────
    await setStatus(jobId, 'downloading', 5);
    await addLog(jobId, 'download', `Starting: ${source_url ?? upload_id}`);

    let videoPath;
    if (source_type === 'youtube') {
      await downloadVideo(source_url, workDir, (pct) => {
        bullJob.updateProgress(Math.round(5 + pct * 0.15));
      });
      // Resolve the actual file (handles f399.mp4 + f140.m4a merge)
      videoPath = await resolveVideoFile(workDir);
    } else {
      const { rows: [upload] } = await db.query(
        `SELECT file_path FROM uploads WHERE id = $1 AND user_id = $2`,
        [upload_id, userId]
      );
      if (!upload) throw new Error('Upload not found');
      videoPath = upload.file_path;
    }

    log.info(`[pipeline] Video ready at: ${videoPath}`);

    // ── Probe metadata ─────────────────────────────────────
    const { title, duration } = await probeVideo(videoPath);
    await db.query(
      `UPDATE jobs SET source_path=$1, title=$2, duration_seconds=$3 WHERE id=$4`,
      [videoPath, title, duration, jobId]
    );
    await addLog(jobId, 'download', `Done. Duration: ${duration}s, Title: ${title}`);

    // ── STEP 1.5: Transcode AV1/HEVC/VP9 → H264 ──────────
    // AV1 decodes at ~2fps on CPU, making clip encoding take hours.
    // We transcode once upfront so all clip encodes are fast.
    await addLog(jobId, 'transcode', 'Checking codec...');
    const originalVideoPath = videoPath;
    videoPath = await transcodeToH264IfNeeded(videoPath);
    if (videoPath !== originalVideoPath) {
      await db.query(`UPDATE jobs SET source_path=$1 WHERE id=$2`, [videoPath, jobId]);
      await addLog(jobId, 'transcode', `Transcoded to H264: ${path.basename(videoPath)}`);
    }

    // ── STEP 2: Extract Audio ──────────────────────────────
    await setStatus(jobId, 'extracting_audio', 22);
    const audioPath = path.join(workDir, 'audio.wav');
    await extractAudio(videoPath, audioPath);
    await db.query(`UPDATE jobs SET audio_path=$1 WHERE id=$2`, [audioPath, jobId]);
    await addLog(jobId, 'audio', 'Audio extracted');

    // ── STEP 3: Transcribe ─────────────────────────────────
    await setStatus(jobId, 'transcribing', 28);
    await addLog(jobId, 'transcribe', 'Starting Whisper...');
    const transcriptData = await transcribeAudio(audioPath, language, (pct) => {
      bullJob.updateProgress(Math.round(28 + pct * 0.30));
    });

    await db.query(
      `INSERT INTO transcripts (job_id, full_text, language, segments)
       VALUES ($1,$2,$3,$4)
       ON CONFLICT (job_id) DO UPDATE SET full_text=$2, segments=$4`,
      [jobId, transcriptData.fullText, language, JSON.stringify(transcriptData.segments)]
    );
    const transcriptPath = path.join(workDir, 'transcript.json');
    await fs.writeFile(transcriptPath, JSON.stringify(transcriptData, null, 2));
    await db.query(`UPDATE jobs SET transcript_path=$1 WHERE id=$2`, [transcriptPath, jobId]);
    await addLog(jobId, 'transcribe', `Done. ${transcriptData.segments.length} segments`);

    // ── STEP 4: Analyze ────────────────────────────────────
    await setStatus(jobId, 'analyzing', 60);
    let candidates = await analyzeTranscript(transcriptData, { maxClips: clip_count });

    // ── FALLBACK: no speech detected — split video evenly ──
    if (candidates.length === 0) {
      await addLog(jobId, 'analyze', 'No speech detected — using scene-based fallback');
      const { rows: [jobRow] } = await db.query(
        `SELECT duration_seconds FROM jobs WHERE id = $1`, [jobId]
      );
      const totalDur  = parseInt(jobRow?.duration_seconds ?? 60);
      const clipDur   = Math.min(45, Math.floor(totalDur / clip_count));
      const spacing   = Math.floor(totalDur / clip_count);

      candidates = Array.from({ length: clip_count }, (_, i) => {
        const start = Math.floor(i * spacing + spacing * 0.1); // slight offset from start
        const end   = Math.min(start + clipDur, totalDur - 1);
        return {
          start,
          end,
          viral_score:        50,
          score_breakdown:    { energy: 50, emotion: 50, pacing: 50 },
          highlight_reason:   `Scene ${i + 1} (${Math.floor(start/60)}:${String(start%60).padStart(2,'0')} - ${Math.floor(end/60)}:${String(end%60).padStart(2,'0')})`,
          transcript_excerpt: '',
          word_timestamps:    [],
        };
      }).filter(c => c.end > c.start + 5); // skip clips shorter than 5s
    }

    await addLog(jobId, 'analyze', `Found ${candidates.length} candidate clips`);

    // ── STEP 5: Generate Clips ─────────────────────────────
    await setStatus(jobId, 'clipping', 65);
    const clipsDir = path.join(STORAGE_BASE, 'outputs', userId, jobId);
    await fs.mkdir(clipsDir, { recursive: true });

    await generateClips(videoPath, transcriptData, candidates, clipsDir, jobId, userId, (i, total) => {
      bullJob.updateProgress(Math.round(65 + (i / total) * 30));
    }, caption_style, music_mood);

    // ── DONE ───────────────────────────────────────────────
    await setStatus(jobId, 'done', 100);
    await addLog(jobId, 'done', '✅ Processing complete');
    await fs.rm(audioPath, { force: true }); // cleanup wav

    // ── Send email notification ────────────────────────────
    try {
      const { rows: [user] } = await db.query(
        `SELECT email FROM users WHERE id = $1`, [userId]
      );
      const { rows: [jobRow] } = await db.query(
        `SELECT title, (SELECT COUNT(*) FROM clips WHERE job_id = $1) AS clip_count FROM jobs WHERE id = $1`,
        [jobId]
      );
      if (user?.email) {
        await sendClipsReadyEmail({
          to:        user.email,
          jobTitle:  jobRow?.title,
          jobId,
          clipCount: parseInt(jobRow?.clip_count ?? 0),
        });
      }
    } catch (emailErr) {
      // Never fail the job because of email
      log.warn(`[email] Failed to send notification: ${emailErr.message}`);
    }

  } catch (err) {
    await setStatus(jobId, 'failed', null, err.message);
    await addLog(jobId, 'error', err.message, 'error', { stack: err.stack });
    throw err;
  }
}

// ── Worker Init ───────────────────────────────────────────
export function initWorkers() {
  const worker = new Worker('video-processing', processVideo, {
    connection:      redisConnection,
    concurrency:     parseInt(process.env.WORKER_CONCURRENCY ?? '2'),
    lockDuration:    300_000,   // 5 min lock — prevents stall during Whisper
    lockRenewTime:   60_000,    // renew every 60s
    stalledInterval: 60_000,    // check for stalls every 60s (default is 30s)
    maxStalledCount: 3,         // allow 3 stalls before failing (default is 1)
    limiter: { max: 2, duration: 60_000 },
  });

  worker.on('completed', (job) => log.info(`✅ Job ${job.id} completed`));
  worker.on('failed',    (job, err) => log.error(`❌ Job ${job?.id} failed: ${err.message}`));
  worker.on('progress',  (job, progress) => log.info(`⏳ Job ${job.id}: ${progress}%`));

  log.info('🎬 Video worker started');
  return worker;
}