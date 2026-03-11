// backend/src/services/analyzer.js
// ============================================================
// Viral Moment Detector
// Rule-based + heuristic analysis of Whisper transcripts.
// No paid API needed — runs entirely locally.
//
// Scoring model (total 100 pts):
//   30pts  — Keyword density (viral trigger words)
//   25pts  — Speech energy (WPM spikes, exclamations)
//   20pts  — Sentiment intensity (positive or strong negative)
//   15pts  — Structural signals (questions, lists, stories)
//   10pts  — Pacing variety (pause → burst pattern)
// ============================================================

// ── Viral Keyword Lexicon ─────────────────────────────────
// Organized by category and weighted by virality potential.
// Expand this list based on your niche.
const KEYWORD_WEIGHTS = {
  // Story hooks
  'never told': 10, 'first time': 9, 'secret': 8, 'nobody knows': 10,
  'i was wrong': 9, 'changed my mind': 8, 'actually': 5, 'plot twist': 10,
  'true story': 8, 'confession': 9, 'i admit': 7, 'real reason': 9,

  // High emotion
  'insane': 7, 'unbelievable': 8, 'shocked': 7, 'mind blown': 9,
  'incredible': 6, 'devastating': 8, 'terrifying': 8, 'hilarious': 7,
  'amazing': 5, 'crazy': 6, 'wild': 6, 'wtf': 9,

  // Knowledge / advice
  'mistake': 7, 'lesson': 6, 'advice': 6, 'tip': 5, 'hack': 7,
  'you should': 6, 'stop doing': 8, 'start doing': 7, 'most people': 7,
  'no one talks': 9, 'the truth': 8, 'fact': 5, 'study shows': 7,

  // Money / success
  'million': 8, 'billion': 9, 'made money': 8, 'lost everything': 9,
  'rich': 6, 'broke': 7, 'salary': 7, 'investment': 6, 'passive income': 7,

  // Numbers / lists
  'three reasons': 7, 'five ways': 6, 'number one': 6, 'top three': 6,
  'most important': 7, 'biggest': 6,
};

// ── Sentence Sentiment ────────────────────────────────────
const POSITIVE_WORDS = new Set([
  'great', 'love', 'amazing', 'perfect', 'excellent', 'best', 'wonderful',
  'fantastic', 'brilliant', 'success', 'win', 'winning', 'happy', 'joy',
  'excited', 'proud', 'incredible', 'awesome', 'outstanding',
]);
const NEGATIVE_WORDS = new Set([
  'terrible', 'awful', 'horrible', 'worst', 'hate', 'failed', 'failure',
  'disaster', 'wrong', 'never', 'destroyed', 'broken', 'lost', 'dead',
  'dangerous', 'scary', 'fear', 'mistake', 'regret', 'depressed',
]);

// ── Main Analysis Entry Point ─────────────────────────────
export async function analyzeTranscript(transcriptData, options = {}) {
  const { maxClips = 5, minDuration = 15, maxDuration = 45 } = options;
  const { segments } = transcriptData;

  // Build a sliding window of segments (15–45 second windows)
  const windows = buildWindows(segments, minDuration, maxDuration);

  // Score each window
  const scored = windows.map(window => ({
    ...window,
    ...scoreWindow(window),
  }));

  // Sort by viral score descending
  scored.sort((a, b) => b.viralScore - a.viralScore);

  // De-duplicate overlapping windows (keep best, skip if >50% overlap)
  const selected = deduplicateWindows(scored, maxClips);

  return selected.map(w => ({
    start: w.start,
    end: w.end,
    viral_score: w.viralScore,
    score_breakdown: w.breakdown,
    highlight_reason: w.reason,
    transcript_excerpt: w.text,
    word_timestamps: w.words,
  }));
}

// ── Build Sliding Windows ─────────────────────────────────
// Creates overlapping time windows from Whisper segments.
// Each window is 15–45 seconds of content.
//
function buildWindows(segments, minDur, maxDur) {
  const windows = [];

  for (let i = 0; i < segments.length; i++) {
    const start = segments[i].start;

    for (let j = i; j < segments.length; j++) {
      const end = segments[j].end;
      const dur = end - start;

      if (dur < minDur) continue;  // too short
      if (dur > maxDur) break;     // too long, stop extending

      const text  = segments.slice(i, j + 1).map(s => s.text).join(' ').trim();
      const words = segments.slice(i, j + 1).flatMap(s => s.words ?? []);

      windows.push({ start, end, dur, text, words, segStart: i, segEnd: j });
    }
  }

  return windows;
}

// ── Score a Window ────────────────────────────────────────
function scoreWindow(window) {
  const { text, words, dur } = window;
  const tokens = text.toLowerCase().split(/\s+/);
  const breakdown = {};
  const reasons = [];

  // 1. Keyword Score (0–30)
  let kwScore = 0;
  const matchedKeywords = [];
  for (const [kw, weight] of Object.entries(KEYWORD_WEIGHTS)) {
    if (text.toLowerCase().includes(kw)) {
      kwScore += weight;
      matchedKeywords.push(kw);
    }
  }
  breakdown.keywords = Math.min(Math.round(kwScore), 30);
  if (matchedKeywords.length) reasons.push(`Keywords: ${matchedKeywords.slice(0, 3).join(', ')}`);

  // 2. Speech Energy Score (0–25)
  const wpm = (tokens.length / dur) * 60;
  const exclamations = (text.match(/!/g) ?? []).length;
  const allCaps = tokens.filter(t => t.length > 3 && t === t.toUpperCase()).length;
  let energyScore = 0;
  if (wpm > 160) energyScore += 15;       // fast speaker
  else if (wpm > 120) energyScore += 8;
  energyScore += Math.min(exclamations * 4, 8);
  energyScore += Math.min(allCaps * 3, 5);
  breakdown.energy = Math.min(energyScore, 25);
  if (wpm > 140) reasons.push(`High WPM: ${Math.round(wpm)}`);

  // 3. Sentiment Score (0–20)
  let posCount = 0, negCount = 0;
  tokens.forEach(t => {
    if (POSITIVE_WORDS.has(t)) posCount++;
    if (NEGATIVE_WORDS.has(t)) negCount++;
  });
  const sentimentIntensity = Math.max(posCount, negCount);
  breakdown.sentiment = Math.min(sentimentIntensity * 4, 20);
  if (sentimentIntensity > 2) reasons.push(posCount > negCount ? 'Strong positive emotion' : 'High tension/conflict');

  // 4. Structural Signals (0–15)
  let structScore = 0;
  const questionCount = (text.match(/\?/g) ?? []).length;
  const hasNumberedList = /\b(first|second|third|one|two|three|\d+\.)\b/i.test(text);
  const hasContrast = /\b(but|however|although|despite|yet|actually)\b/i.test(text);
  const hasStory = /\b(then|suddenly|realized|moment|happened|remember)\b/i.test(text);
  if (questionCount > 1) { structScore += 8; reasons.push('Multiple questions'); }
  if (hasNumberedList)   { structScore += 5; reasons.push('Numbered list/steps'); }
  if (hasContrast)       { structScore += 4; reasons.push('Contrast/surprise'); }
  if (hasStory)          { structScore += 4; reasons.push('Story structure'); }
  breakdown.structure = Math.min(structScore, 15);

  // 5. Pacing (pause-burst pattern) (0–10)
  let pacingScore = 0;
  if (words.length > 3) {
    const gaps = [];
    for (let i = 1; i < words.length; i++) {
      const gap = (words[i].start ?? 0) - (words[i - 1].end ?? 0);
      gaps.push(gap);
    }
    const avgGap  = gaps.reduce((a, b) => a + b, 0) / gaps.length;
    const maxGap  = Math.max(...gaps);
    const hasLongPause = maxGap > 1.5; // dramatic pause
    if (hasLongPause) { pacingScore += 5; reasons.push('Dramatic pause detected'); }
    if (avgGap < 0.15) pacingScore += 5; // rapid-fire speech
  }
  breakdown.pacing = Math.min(pacingScore, 10);

  const viralScore = Math.min(
    breakdown.keywords + breakdown.energy + breakdown.sentiment +
    breakdown.structure + breakdown.pacing,
    100
  );

  return {
    viralScore: Math.round(viralScore),
    breakdown,
    reason: reasons.join(' · ') || 'General interest',
  };
}

// ── De-duplicate Overlapping Windows ─────────────────────
// Prevents selecting two clips that are 80% the same content.
//
function deduplicateWindows(sorted, maxClips) {
  const selected = [];

  for (const candidate of sorted) {
    if (selected.length >= maxClips) break;

    const overlaps = selected.some(sel => {
      const overlapStart = Math.max(sel.start, candidate.start);
      const overlapEnd   = Math.min(sel.end, candidate.end);
      const overlap      = Math.max(0, overlapEnd - overlapStart);
      const shorter      = Math.min(sel.dur, candidate.dur);
      return overlap / shorter > 0.5; // >50% overlap = skip
    });

    if (!overlaps) selected.push(candidate);
  }

  return selected;
}
