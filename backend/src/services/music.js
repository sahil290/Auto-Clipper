// backend/src/services/music.js
// Downloads royalty-free tracks via yt-dlp from YouTube Audio Library
// All tracks are free for commercial use (YouTube Audio Library license)

import path from 'path';
import fs from 'fs/promises';
import { execa } from 'execa';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MUSIC_DIR = path.resolve(process.env.MUSIC_PATH ?? path.join(__dirname, '../../../music'));
const MUSIC_VOL = parseFloat(process.env.MUSIC_VOLUME ?? '0.35');

function getBin(envKey, winDefault, unixFallback) {
  if (process.env[envKey]) return process.env[envKey];
  return process.platform === 'win32' ? winDefault : unixFallback;
}
const FFMPEG  = () => getBin('FFMPEG_PATH',  'C:\\ffmpeg\\bin\\ffmpeg.exe',  'ffmpeg');
const FFPROBE = () => getBin('FFPROBE_PATH', 'C:\\ffmpeg\\bin\\ffprobe.exe', 'ffprobe');
const YTDLP   = () => getBin('YT_DLP_PATH',  'C:\\Users\\LENOVO\\AppData\\Local\\Python\\pythoncore-3.14-64\\Scripts\\yt-dlp.exe', 'yt-dlp');
const OPTS    = { windowsHide: true, env: { ...process.env } };

// YouTube Audio Library — free for commercial use
// These are stable YouTube watch URLs
export const TRACKS = [
  { id: 'hype_1',      mood: 'hype',      name: 'Acid Trumpet',       file: 'hype_acid_trumpet.mp3',        ytId: 'lZmCgRCdTUY', energy: 9 },
  { id: 'hype_2',      mood: 'hype',      name: 'Run Amok',           file: 'hype_run_amok.mp3',            ytId: 'v6s_hfMKAFI', energy: 8 },
  { id: 'cinematic_1', mood: 'cinematic', name: 'Powerful Trailer',   file: 'cinematic_powerful_trailer.mp3',ytId: null,          energy: 7 }, // already downloaded
  { id: 'cinematic_2', mood: 'cinematic', name: 'impact Moderato',    file: 'cinematic_impact_moderato.mp3', ytId: 'tgbNymZ7vqY', energy: 8 },
  { id: 'chill_1',     mood: 'chill',     name: 'Chill Abstract',     file: 'chill_abstract.mp3',           ytId: 'rFjDD7wTB_U', energy: 3 },
  { id: 'chill_2',     mood: 'chill',     name: 'Easy Lemon',         file: 'chill_easy_lemon.mp3',         ytId: 'X3e-bvEfRzQ', energy: 3 },
  { id: 'emotional_1', mood: 'emotional', name: 'Rise Up',            file: 'emotional_rise_up.mp3',        ytId: null,          energy: 5 }, // already downloaded
  { id: 'emotional_2', mood: 'emotional', name: 'Inspire',            file: 'emotional_inspire.mp3',        ytId: 'MgIAIYoTqoY', energy: 6 },
  { id: 'trap_1',      mood: 'trap',      name: 'Hip Hop Beat',       file: 'trap_hip_hop_beat.mp3',        ytId: 'wbAalWwSqbQ', energy: 8 },
  { id: 'trap_2',      mood: 'trap',      name: 'Funk Down',          file: 'trap_funk_down.mp3',           ytId: 'U8z7L9EWQPI', energy: 7 },
];

export function autoSelectTrack(viralScore = 50, scoreBreakdown = {}) {
  const energy = scoreBreakdown?.energy ?? viralScore;
  let mood;
  if (energy >= 75)      mood = Math.random() > 0.5 ? 'hype'      : 'cinematic';
  else if (energy >= 55) mood = Math.random() > 0.5 ? 'cinematic' : 'trap';
  else if (energy >= 35) mood = Math.random() > 0.5 ? 'emotional' : 'trap';
  else                   mood = 'chill';
  const moodTracks = TRACKS.filter(t => t.mood === mood);
  return moodTracks[Math.floor(Math.random() * moodTracks.length)];
}

export async function getAvailableTracks() {
  try {
    await fs.mkdir(MUSIC_DIR, { recursive: true });
    const files = await fs.readdir(MUSIC_DIR);
    return TRACKS.map(t => ({ ...t, available: files.includes(t.file) }));
  } catch {
    return TRACKS.map(t => ({ ...t, available: false }));
  }
}

export async function downloadTrack(track) {
  await fs.mkdir(MUSIC_DIR, { recursive: true });
  const dest = path.join(MUSIC_DIR, track.file);

  // Skip if already downloaded
  try { await fs.access(dest); console.log(`[music] Already have ${track.file}`); return dest; } catch {}

  // Skip if no YouTube ID (already handled manually)
  if (!track.ytId) {
    console.log(`[music] No ytId for ${track.name}, skipping`);
    return null;
  }

  console.log(`[music] Downloading "${track.name}" via yt-dlp...`);

  const tmpBase = path.join(MUSIC_DIR, `tmp_${track.id}`);

  await execa(YTDLP(), [
    `https://www.youtube.com/watch?v=${track.ytId}`,
    '--extract-audio',
    '--audio-format', 'mp3',
    '--audio-quality', '128K',
    '--output', `${tmpBase}.%(ext)s`,
    '--no-playlist',
    '--quiet',
  ], { ...OPTS, timeout: 120_000 });

  // yt-dlp outputs as tmpBase.mp3
  const tmpFile = `${tmpBase}.mp3`;
  await fs.rename(tmpFile, dest);
  console.log(`[music] Downloaded "${track.name}" → ${track.file}`);
  return dest;
}

export async function downloadAllTracks() {
  console.log('[music] Downloading all tracks via yt-dlp...');
  const results = [];
  for (const track of TRACKS) {
    try {
      const filePath = await downloadTrack(track);
      results.push({ ...track, filePath, success: true });
    } catch (err) {
      console.error(`[music] Failed "${track.name}":`, err.message);
      results.push({ ...track, success: false, error: err.message });
    }
  }
  return results;
}

export async function mixMusicIntoClip(videoPath, trackId, outputPath) {
  const track = TRACKS.find(t => t.id === trackId);
  if (!track) throw new Error(`Unknown track ID: ${trackId}`);

  const musicPath = path.join(MUSIC_DIR, track.file);
  try { await fs.access(musicPath); } catch { await downloadTrack(track); }

  console.log(`[music] Mixing "${track.name}" into ${path.basename(videoPath)}`);

  const { stdout } = await execa(FFPROBE(), [
    '-v', 'error', '-show_entries', 'format=duration',
    '-of', 'default=noprint_wrappers=1:nokey=1', videoPath,
  ], OPTS);
  const duration = parseFloat(stdout.trim());

  await execa(FFMPEG(), [
    '-i', videoPath,
    '-stream_loop', '-1',
    '-i', musicPath,
    '-filter_complex',
    `[1:a]volume=${MUSIC_VOL},atrim=0:${duration}[music];[0:a][music]amix=inputs=2:duration=first:dropout_transition=2[aout]`,
    '-map', '0:v',
    '-map', '[aout]',
    '-c:v', 'copy',
    '-c:a', 'aac', '-b:a', '128k',
    '-shortest',
    '-y', outputPath,
  ], { ...OPTS, timeout: 120_000 });

  console.log(`[music] Done: ${path.basename(outputPath)}`);
}