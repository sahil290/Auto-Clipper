// backend/src/services/downloader.js
import { execa } from 'execa';
import path from 'path';
import fs from 'fs/promises';

// ── Resolve binary paths ──────────────────────────────────
// Priority: .env variable → known Windows path → fallback
function getBin(envKey, windowsDefault, unixFallback) {
  if (process.env[envKey]) return process.env[envKey];
  if (process.platform === 'win32') return windowsDefault;
  return unixFallback;
}

function getYtDlp() {
  return getBin(
    'YT_DLP_PATH',
    `C:\\Users\\${process.env.USERNAME}\\AppData\\Local\\Python\\pythoncore-3.14-64\\Scripts\\yt-dlp.exe`,
    'yt-dlp'
  );
}

function getFfmpeg() {
  return getBin('FFMPEG_PATH', 'C:\\ffmpeg\\bin\\ffmpeg.exe', 'ffmpeg');
}

// ── Download ──────────────────────────────────────────────
export async function downloadVideo(url, outputDir, onProgress) {
  const ytdlp = getYtDlp();
  const outputTemplate = path.join(outputDir, 'source.%(ext)s');

  console.log(`[downloader] yt-dlp binary: ${ytdlp}`);

  const args = [
    url,
    '-f', 'bestvideo[ext=mp4]+bestaudio[ext=m4a]/bestvideo+bestaudio/best',
    '--merge-output-format', 'mp4',
    '--no-playlist',
    '--no-warnings',
    '--write-info-json',
    '--no-write-thumbnail',
    '--socket-timeout', '30',
    '--retries', '3',
    '--fragment-retries', '5',
    '-o', outputTemplate,
  ];

  const proc = execa(ytdlp, args, {
    // NO shell:true — pass the exe path directly, no shell needed
    windowsHide: true,
    env: { ...process.env },
    all: true,
  });

  proc.all?.on('data', (chunk) => {
    const line = chunk.toString();
    process.stdout.write(line);
    const match = line.match(/(\d+\.?\d*)%/);
    if (match && onProgress) onProgress(parseFloat(match[1]) / 100);
  });

  await proc;

  // Find the output file
  const files = await fs.readdir(outputDir);
  const videoExts = ['.mp4', '.webm', '.mkv', '.avi'];
  const video = files.find(f =>
    f.startsWith('source.') && videoExts.includes(path.extname(f).toLowerCase())
  );
  if (!video) throw new Error('yt-dlp finished but no video file found in: ' + outputDir);

  const videoPath = path.join(outputDir, video);

  // Convert to mp4 if needed
  if (path.extname(video).toLowerCase() !== '.mp4') {
    console.log(`[downloader] Converting ${video} → mp4`);
    const mp4Path = path.join(outputDir, 'source.mp4');
    await execa(getFfmpeg(), [
      '-i', videoPath, '-c:v', 'libx264', '-c:a', 'aac', '-y', mp4Path
    ], { windowsHide: true, env: { ...process.env } });
    await fs.rm(videoPath, { force: true });
    return mp4Path;
  }

  return videoPath;
}

export async function getVideoInfo(url) {
  const ytdlp = getYtDlp();
  const { stdout } = await execa(ytdlp, [
    '--dump-json', '--no-playlist', '--no-download', url,
  ], { windowsHide: true, env: { ...process.env } });

  const info = JSON.parse(stdout);
  return {
    title:       info.title,
    duration:    info.duration,
    thumbnail:   info.thumbnail,
    channel:     info.channel,
    description: info.description?.slice(0, 500),
    uploadDate:  info.upload_date,
  };
}