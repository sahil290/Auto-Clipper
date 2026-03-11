// backend/src/services/whisper.js
import { execa } from 'execa';
import path from 'path';
import fs from 'fs/promises';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WHISPER_SCRIPT = path.join(__dirname, '../../../scripts/transcribe.py');
const WHISPER_MODEL  = process.env.WHISPER_MODEL  ?? 'small';
const WHISPER_DEVICE = process.env.WHISPER_DEVICE ?? 'cpu';

function getPython() {
  if (process.env.PYTHON_PATH) return process.env.PYTHON_PATH;
  if (process.platform === 'win32') {
    return `C:\\Users\\${process.env.USERNAME}\\AppData\\Local\\Python\\pythoncore-3.14-64\\python.exe`;
  }
  return 'python3';
}

const OPTS = { windowsHide: true, env: { ...process.env } };

export async function transcribeAudio(audioPath, language = 'en', onProgress) {
  const python = getPython();
  const outputJsonPath = audioPath.replace('.wav', '.transcript.json');

  console.log(`[whisper] Python: ${python}`);
  console.log(`[whisper] Script: ${WHISPER_SCRIPT}`);
  console.log(`[whisper] Model:  ${WHISPER_MODEL}`);

  const proc = execa(python, [
    WHISPER_SCRIPT,
    '--audio',    audioPath,
    '--model',    WHISPER_MODEL,
    '--device',   WHISPER_DEVICE,
    '--language', language,
    '--output',   outputJsonPath,
  ], { ...OPTS, all: true });

  proc.all?.on('data', (chunk) => {
    const line = chunk.toString();
    process.stdout.write(line);
    const match = line.match(/(\d+)%/);
    if (match && onProgress) onProgress(parseInt(match[1]) / 100);
  });

  await proc;

  const raw = JSON.parse(await fs.readFile(outputJsonPath, 'utf-8'));
  return normalizeTranscript(raw);
}

function normalizeTranscript(raw) {
  const segments = raw.segments.map(seg => ({
    id:    seg.id,
    start: seg.start,
    end:   seg.end,
    text:  seg.text.trim(),
    words: (seg.words ?? []).map(w => ({
      word:  w.word,
      start: w.start,
      end:   w.end,
      prob:  w.probability,
    })),
  }));
  return { segments, fullText: segments.map(s => s.text).join(' '), language: raw.language };
}