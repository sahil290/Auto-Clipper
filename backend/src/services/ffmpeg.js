// backend/src/services/ffmpeg.js
// Optimised: single-pass encode (cut+vertical+subtitles+music in one FFmpeg call)

import { execa } from 'execa';
import path from 'path';
import fs from 'fs/promises';

function getBin(envKey, windowsDefault, unixFallback) {
  if (process.env[envKey]) return process.env[envKey];
  return process.platform === 'win32' ? windowsDefault : unixFallback;
}

const FFMPEG  = () => getBin('FFMPEG_PATH',  'C:\\ffmpeg\\bin\\ffmpeg.exe',  'ffmpeg');
const FFPROBE = () => getBin('FFPROBE_PATH', 'C:\\ffmpeg\\bin\\ffprobe.exe', 'ffprobe');
const OPTS    = { windowsHide: true, env: { ...process.env } };

// ── 1. Extract Audio ──────────────────────────────────────
export async function extractAudio(videoPath, outputWavPath) {
  videoPath      = path.resolve(videoPath);
  outputWavPath  = path.resolve(outputWavPath);
  await execa(FFMPEG(), [
    '-i', videoPath,
    '-vn', '-acodec', 'pcm_s16le', '-ar', '16000', '-ac', '1',
    '-y', outputWavPath,
  ], OPTS);
}

// ── 2. Probe video duration ───────────────────────────────
export async function probeDuration(videoPath) {
  const { stdout } = await execa(FFPROBE(), [
    '-v', 'error',
    '-show_entries', 'format=duration',
    '-of', 'default=noprint_wrappers=1:nokey=1',
    videoPath,
  ], OPTS);
  return parseFloat(stdout.trim());
}


// ── 3. Transcode to H264 if needed (AV1/HEVC/VP9 are too slow to decode) ──
export async function transcodeToH264IfNeeded(videoPath) {
  videoPath = path.resolve(videoPath);

  // Probe the codec
  const { stdout } = await execa(FFPROBE(), [
    '-v', 'error',
    '-select_streams', 'v:0',
    '-show_entries', 'stream=codec_name,r_frame_rate',
    '-of', 'json',
    videoPath,
  ], OPTS);

  const info    = JSON.parse(stdout);
  const stream  = info.streams?.[0];
  const codec   = stream?.codec_name ?? '';
  const fpsStr  = stream?.r_frame_rate ?? '30/1';
  const [n, d]  = fpsStr.split('/').map(Number);
  const fps     = d ? n / d : 30;

  const needsTranscode = ['av1', 'hevc', 'vp9', 'vp8'].includes(codec) || fps > 30;

  if (!needsTranscode) {
    console.log(`[transcode] Codec ${codec} @ ${fps.toFixed(0)}fps — skipping`);
    return videoPath;
  }

  console.log(`[transcode] Codec ${codec} @ ${fps.toFixed(0)}fps — transcoding to H264 (ultrafast)...`);
  const outPath = videoPath.replace(/\.mp4$/, '_h264.mp4');

  await execa(FFMPEG(), [
    '-i', videoPath,
    '-c:v', 'libx264',
    '-crf', '26',          // slightly lower quality but much faster
    '-preset', 'ultrafast', // fastest possible — 3x faster than 'fast'
    '-vf', 'fps=30',        // cap at 30fps
    '-c:a', 'copy',
    '-movflags', '+faststart',
    '-y', outPath,
  ], { ...OPTS, timeout: 600_000 });

  console.log(`[transcode] ✓ Done → ${path.basename(outPath)}`);
  return outPath;
}

// ── 4. TWO-PASS: cut+vertical+music (pass1), subtitles (pass2) ──
// The FFmpeg subtitles filter inside filter_complex hangs on Windows
// due to libass path handling. Two separate passes fixes this reliably.
export async function encodeClip({
  videoPath,
  startSec,
  endSec,
  assPath,
  musicPath,
  musicVol = 0.35,
  outputPath,
  width = 1080,
  height = 1920,
  crf = 20,
  preset = 'fast',
}) {
  videoPath  = path.resolve(videoPath);
  outputPath = path.resolve(outputPath);
  if (assPath)   assPath   = path.resolve(assPath);
  if (musicPath) musicPath = path.resolve(musicPath);

  const duration = endSec - startSec;

  // ── PASS 1: cut + vertical pillarbox + optional music ─
  const verticalFilter = [
    `[0:v]split=2[orig][bg]`,
    `[bg]scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height},boxblur=luma_radius=20:luma_power=2[blurred]`,
    `[orig]scale=${width}:-2[scaled]`,
    `[blurred][scaled]overlay=(W-w)/2:(H-h)/2[out]`,
  ].join(';');

  const inputs = ['-ss', String(startSec), '-to', String(endSec), '-i', videoPath];
  let audioFilter = '';
  let audioOut    = '0:a';

  if (musicPath) {
    inputs.push('-stream_loop', '-1', '-i', musicPath);
    audioFilter = `;[1:a]volume=${musicVol},atrim=0:${duration},asetpts=PTS-STARTPTS[music];[0:a][music]amix=inputs=2:duration=first[aout]`;
    audioOut    = '[aout]';
  }

  const pass1Out = assPath ? outputPath.replace(/\.mp4$/, '_p1.mp4') : outputPath;

  const pass1Args = [
    ...inputs,
    '-filter_complex', verticalFilter + audioFilter,
    '-map', '[out]',
    '-map', audioOut,
    '-c:v', 'libx264', '-crf', String(crf), '-preset', preset,
    '-c:a', 'aac', '-b:a', '128k',
    '-movflags', '+faststart',
    '-shortest',
    '-y', pass1Out,
  ];

  console.log(`[ffmpeg] Pass1: -ss ${startSec} -to ${endSec} -> ${path.basename(pass1Out)}`);
  try {
    await execa(FFMPEG(), pass1Args, { ...OPTS, timeout: 300_000 });
  } catch (err) {
    console.error(`[ffmpeg] Pass1 FAILED:\n${err.stderr?.slice(-2000)}`);
    throw err;
  }

  if (!assPath) return; // no subtitles needed, done

  // ── PASS 2: burn ASS subtitles ────────────────────────
  const dir    = path.dirname(outputPath);
  const tmpAss = path.join(dir, '_sub.ass');
  await fs.copyFile(assPath, tmpAss);

  const escapedAss = tmpAss
    .replace(/\\/g, '/')
    .replace(/^([A-Za-z]):/, '$1\\:');

  const pass2Args = [
    '-i', pass1Out,
    '-vf', `subtitles='${escapedAss}'`,
    '-c:v', 'libx264', '-crf', String(crf), '-preset', preset,
    '-c:a', 'copy',
    '-movflags', '+faststart',
    '-y', outputPath,
  ];

  console.log(`[ffmpeg] Pass2 (subs): ${path.basename(pass1Out)} -> ${path.basename(outputPath)}`);
  try {
    await execa(FFMPEG(), pass2Args, { ...OPTS, timeout: 300_000 });
  } catch (err) {
    console.error(`[ffmpeg] Pass2 FAILED (using no-subs fallback):\n${err.stderr?.slice(-2000)}`);
    await fs.rename(pass1Out, outputPath);
    return;
  } finally {
    await fs.rm(tmpAss,   { force: true });
    await fs.rm(pass1Out, { force: true }).catch(() => {});
  }
}

// ── 4. Generate Thumbnail ─────────────────────────────────
export async function generateThumbnail(videoPath, outputJpgPath) {
  videoPath     = path.resolve(videoPath);
  outputJpgPath = path.resolve(outputJpgPath);
  const duration = await probeDuration(videoPath);
  const seekTo   = (duration / 2).toFixed(2);
  await execa(FFMPEG(), [
    '-ss', seekTo, '-i', videoPath,
    '-vframes', '1', '-q:v', '2',
    '-vf', 'scale=540:960',
    '-y', outputJpgPath,
  ], OPTS);
}

// ── 5. Generate SRT (kept for reference) ─────────────────
export async function generateSRT(wordTimestamps, outputSrtPath, clipStartSec = 0) {
  const WORDS_PER_SUBTITLE = 4;
  const lines = [];
  let idx = 1;
  for (let i = 0; i < wordTimestamps.length; i += WORDS_PER_SUBTITLE) {
    const chunk = wordTimestamps.slice(i, i + WORDS_PER_SUBTITLE);
    const start = chunk[0].start - clipStartSec;
    const end   = chunk[chunk.length - 1].end - clipStartSec;
    const text  = chunk.map(w => w.word.trim()).join(' ');
    lines.push(`${idx}`, `${srtTime(start)} --> ${srtTime(end)}`, text, '');
    idx++;
  }
  await fs.writeFile(outputSrtPath, lines.join('\n'), 'utf8');
}

// Legacy exports — kept so old imports don't break
export async function cutClip(videoPath, startSec, endSec, outputPath) {
  await execa(FFMPEG(), [
    '-ss', String(startSec), '-to', String(endSec), '-i', videoPath,
    '-c:v', 'libx264', '-crf', '18', '-preset', 'fast',
    '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart',
    '-y', outputPath,
  ], OPTS);
}

export async function convertToVertical(inputPath, outputPath) {
  const vf = [
    `split=2[original][bg]`,
    `[bg]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=luma_radius=20:luma_power=2[blurred]`,
    `[original]scale=1080:-2[scaled]`,
    `[blurred][scaled]overlay=(W-w)/2:(H-h)/2[out]`,
  ].join(';');
  await execa(FFMPEG(), [
    '-i', inputPath, '-filter_complex', vf, '-map', '[out]', '-map', '0:a',
    '-c:v', 'libx264', '-crf', '20', '-preset', 'fast',
    '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart',
    '-y', outputPath,
  ], OPTS);
}

export async function burnSubtitles(inputPath, srtPath, outputPath) {
  const tmpSrt    = outputPath.replace(/\.mp4$/, '_tmp_sub.srt');
  await fs.copyFile(srtPath, tmpSrt);
  const escaped   = tmpSrt.replace(/\\/g, '/').replace(/^([A-Za-z]):/, '$1\\:');
  const style     = 'FontName=Arial,FontSize=14,PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,Outline=2,Shadow=1,Bold=-1,Alignment=2,MarginV=60,MarginL=40,MarginR=40';
  try {
    await execa(FFMPEG(), [
      '-i', inputPath,
      '-vf', `subtitles='${escaped}':force_style='${style}'`,
      '-c:v', 'libx264', '-crf', '20', '-preset', 'fast',
      '-c:a', 'copy', '-y', outputPath,
    ], OPTS);
  } finally { await fs.rm(tmpSrt, { force: true }); }
}

export async function burnASS(inputPath, assPath, outputPath) {
  const dir    = path.dirname(outputPath);
  const tmpAss = path.join(dir, '_tmp_karaoke.ass');
  await fs.copyFile(assPath, tmpAss);
  const escaped = tmpAss.replace(/\\/g, '/').replace(/^([A-Za-z]):/, '$1\\:');
  try {
    await execa(FFMPEG(), [
      '-i', inputPath,
      '-vf', `subtitles='${escaped}'`,
      '-c:v', 'libx264', '-crf', '20', '-preset', 'fast',
      '-c:a', 'copy', '-y', outputPath,
    ], { ...OPTS, timeout: 120_000 });
  } finally { await fs.rm(tmpAss, { force: true }); }
}

export async function getVideoEncoder() {
  try {
    const { stdout } = await execa(FFMPEG(), ['-encoders'], OPTS);
    if (stdout.includes('h264_nvenc'))        return 'h264_nvenc';
    if (stdout.includes('h264_videotoolbox')) return 'h264_videotoolbox';
    if (stdout.includes('h264_vaapi'))        return 'h264_vaapi';
    return 'libx264';
  } catch { return 'libx264'; }
}

function srtTime(s) {
  const h = Math.floor(s/3600), m = Math.floor((s%3600)/60), sec = Math.floor(s%60), ms = Math.round((s%1)*1000);
  return `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(sec).padStart(2,'0')},${String(ms).padStart(3,'0')}`;
}