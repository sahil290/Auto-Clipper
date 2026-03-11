// backend/src/services/captions.js
import fs from 'fs/promises';

function assHeader({ playResX = 1080, playResY = 1920 } = {}) {
  return `[Script Info]
ScriptType: v4.00+
PlayResX: ${playResX}
PlayResY: ${playResY}
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
`;
}

// ASS color: &HAABBGGRR
const WHITE       = '&H00FFFFFF';
const YELLOW      = '&H0000FFFF';
const BLACK       = '&H00000000';
const TRANSPARENT = '&HFF000000';
const CYAN        = '&H00FFFF00';
const ORANGE      = '&H000045FF';
const GRAY        = '&H00DDDDDD';
const BG_BLACK    = '&HAA000000';

function assTime(sec) {
  const h  = Math.floor(sec / 3600);
  const m  = Math.floor((sec % 3600) / 60);
  const s  = Math.floor(sec % 60);
  const cs = Math.round((sec % 1) * 100);
  return `${h}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}.${String(cs).padStart(2,'0')}`;
}

function groupWords(words, clipStartSec, wordsPerLine = 4) {
  const lines = [];
  for (let i = 0; i < words.length; i += wordsPerLine) {
    const chunk = words.slice(i, i + wordsPerLine);
    if (!chunk.length) continue;
    lines.push({
      start: Math.max(0, chunk[0].start - clipStartSec),
      end:   Math.max(0, chunk[chunk.length - 1].end - clipStartSec),
      text:  chunk.map(w => w.word.trim()).join(' '),
    });
  }
  return lines;
}

function buildASS(styleLine, lines, styleName) {
  const header = assHeader();
  const events = ['[Events]', 'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text'];
  for (const line of lines) {
    events.push(`Dialogue: 0,${assTime(line.start)},${assTime(line.end)},${styleName},,0,0,0,,${line.text}`);
  }
  return header + styleLine + '\n' + events.join('\n') + '\n';
}

// ── KARAOKE — white→yellow word highlight ────────────────
export async function generateKaraokeASS(words, outputPath, clipStartSec = 0) {
  const WORDS_PER_LINE = 4;
  const lines = [];
  for (let i = 0; i < words.length; i += WORDS_PER_LINE) {
    const chunk = words.slice(i, i + WORDS_PER_LINE);
    if (!chunk.length) continue;
    let karaokeText = '';
    for (const w of chunk) {
      const dur = Math.round((w.end - w.start) * 100);
      karaokeText += `{\\kf${dur}}${w.word.trim()} `;
    }
    lines.push({
      start: Math.max(0, chunk[0].start - clipStartSec),
      end:   Math.max(0, chunk[chunk.length - 1].end - clipStartSec),
      text:  karaokeText.trim(),
    });
  }
  // FontSize 56 — big & readable, yellow karaoke highlight
  const styleLine = `Style: Karaoke,Arial,56,${WHITE},${YELLOW},${BLACK},${TRANSPARENT},-1,0,0,0,100,100,0,0,1,4,2,2,60,60,150,1\n`;
  const header = assHeader();
  const events = ['[Events]', 'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text'];
  for (const l of lines) events.push(`Dialogue: 0,${assTime(l.start)},${assTime(l.end)},Karaoke,,0,0,0,,${l.text}`);
  await fs.writeFile(outputPath, header + styleLine + '\n' + events.join('\n') + '\n', 'utf8');
}

// ── CLASSIC — clean white with outline ───────────────────
export async function generateClassicASS(words, outputPath, clipStartSec = 0) {
  const lines     = groupWords(words, clipStartSec, 4);
  const styleLine = `Style: Classic,Arial,52,${WHITE},${WHITE},${BLACK},${TRANSPARENT},-1,0,0,0,100,100,0,0,1,4,1,2,60,60,150,1\n`;
  await fs.writeFile(outputPath, buildASS(styleLine, lines, 'Classic'), 'utf8');
}

// ── BOLD — thick black outline ────────────────────────────
export async function generateBoldASS(words, outputPath, clipStartSec = 0) {
  const lines     = groupWords(words, clipStartSec, 3);
  const styleLine = `Style: Bold,Arial,64,${WHITE},${WHITE},${BLACK},${TRANSPARENT},-1,0,0,0,100,100,0,0,1,6,0,2,60,60,150,1\n`;
  await fs.writeFile(outputPath, buildASS(styleLine, lines, 'Bold'), 'utf8');
}

// ── NEON — glowing cyan ───────────────────────────────────
export async function generateNeonASS(words, outputPath, clipStartSec = 0) {
  const lines     = groupWords(words, clipStartSec, 4);
  const styleLine = `Style: Neon,Arial,54,${CYAN},${CYAN},${CYAN},${CYAN},-1,0,0,0,100,100,0,0,1,0,6,2,60,60,150,1\n`;
  await fs.writeFile(outputPath, buildASS(styleLine, lines, 'Neon'), 'utf8');
}

// ── MINIMAL — small subtle gray ──────────────────────────
export async function generateMinimalASS(words, outputPath, clipStartSec = 0) {
  const lines     = groupWords(words, clipStartSec, 5);
  const styleLine = `Style: Minimal,Arial,40,${GRAY},${GRAY},${BLACK},${TRANSPARENT},0,0,0,0,100,100,1,0,1,2,0,2,60,60,150,1\n`;
  await fs.writeFile(outputPath, buildASS(styleLine, lines, 'Minimal'), 'utf8');
}

// ── SHADOW — deep drop shadow ────────────────────────────
export async function generateShadowASS(words, outputPath, clipStartSec = 0) {
  const lines     = groupWords(words, clipStartSec, 4);
  const styleLine = `Style: Shadow,Arial,54,${WHITE},${WHITE},${BLACK},${BLACK},-1,0,0,0,100,100,0,0,1,2,6,2,60,60,150,1\n`;
  await fs.writeFile(outputPath, buildASS(styleLine, lines, 'Shadow'), 'utf8');
}

// ── FIRE — orange with red glow ──────────────────────────
export async function generateFireASS(words, outputPath, clipStartSec = 0) {
  const lines     = groupWords(words, clipStartSec, 3);
  const styleLine = `Style: Fire,Arial,60,${ORANGE},${ORANGE},${BLACK},${TRANSPARENT},-1,0,0,0,100,100,0,0,1,4,3,2,60,60,150,1\n`;
  await fs.writeFile(outputPath, buildASS(styleLine, lines, 'Fire'), 'utf8');
}

// ── BOXED — text on semi-transparent background ──────────
export async function generateBoxedASS(words, outputPath, clipStartSec = 0) {
  const lines     = groupWords(words, clipStartSec, 4);
  const styleLine = `Style: Boxed,Arial,50,${WHITE},${WHITE},${BLACK},${BG_BLACK},-1,0,0,0,100,100,0,0,3,8,0,2,60,60,150,1\n`;
  await fs.writeFile(outputPath, buildASS(styleLine, lines, 'Boxed'), 'utf8');
}

// ── Unified factory ───────────────────────────────────────
export async function generateASSFromWords(words, outputPath, clipStartSec = 0, style = 'classic') {
  switch (style) {
    case 'karaoke':  return generateKaraokeASS(words, outputPath, clipStartSec);
    case 'bold':     return generateBoldASS(words, outputPath, clipStartSec);
    case 'neon':     return generateNeonASS(words, outputPath, clipStartSec);
    case 'minimal':  return generateMinimalASS(words, outputPath, clipStartSec);
    case 'shadow':   return generateShadowASS(words, outputPath, clipStartSec);
    case 'fire':     return generateFireASS(words, outputPath, clipStartSec);
    case 'boxed':    return generateBoxedASS(words, outputPath, clipStartSec);
    case 'classic':
    default:         return generateClassicASS(words, outputPath, clipStartSec);
  }
}

// legacy export kept for captions route compatibility
export async function generateCaptionFile(style, words, outputPath, clipStartSec = 0) {
  return generateASSFromWords(words, outputPath, clipStartSec, style);
}