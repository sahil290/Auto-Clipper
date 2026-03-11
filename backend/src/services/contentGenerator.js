// backend/src/services/contentGenerator.js
// Generates titles, captions, hashtags and hooks for all platforms using Claude

const CLAUDE_API = 'https://api.anthropic.com/v1/messages';

export async function generateClipContent({ title, highlightReason, transcriptExcerpt, viralScore, duration }) {
  const hasKey = !!process.env.ANTHROPIC_API_KEY;

  // ── Fallback if no API key ────────────────────────────────
  if (!hasKey) {
    return buildFallback({ title, highlightReason, transcriptExcerpt });
  }

  const context = [
    title             && `Video title: ${title}`,
    highlightReason   && `Why this moment is interesting: ${highlightReason}`,
    transcriptExcerpt && `What was said: "${transcriptExcerpt}"`,
    viralScore        && `Viral score: ${viralScore}/100`,
    duration          && `Clip duration: ${Math.round(duration)} seconds`,
  ].filter(Boolean).join('\n');

  const prompt = `You are a viral social media content strategist. Based on this video clip, generate ready-to-post content for multiple platforms.

CLIP CONTEXT:
${context}

Generate a JSON response with EXACTLY this structure (no markdown, pure JSON):
{
  "title": "A punchy 6-8 word clip title",
  "tiktok": {
    "caption": "A 1-2 sentence TikTok caption with energy and a hook. Include 1-2 emojis.",
    "hashtags": ["hashtag1", "hashtag2", "hashtag3", "hashtag4", "hashtag5", "hashtag6", "hashtag7", "hashtag8", "hashtag9", "hashtag10", "hashtag11", "hashtag12", "hashtag13", "hashtag14", "hashtag15"]
  },
  "instagram": {
    "caption": "A 2-3 sentence Instagram caption. More polished than TikTok. End with a question to drive comments.",
    "hashtags": ["hashtag1", "hashtag2", "hashtag3", "hashtag4", "hashtag5", "hashtag6", "hashtag7", "hashtag8", "hashtag9", "hashtag10", "hashtag11", "hashtag12", "hashtag13", "hashtag14", "hashtag15"]
  },
  "youtube": {
    "title": "YouTube Shorts title (max 60 chars, include keywords)",
    "description": "2-3 sentences for the YouTube description. Include what happens in the clip."
  },
  "hooks": [
    "Hook option 1 — a question that makes viewers stop scrolling",
    "Hook option 2 — a bold statement or surprising claim",
    "Hook option 3 — a 'POV:' or 'When...' style opener"
  ]
}

Rules:
- No hashtag symbols in the hashtags array (just the word)
- Hashtags must be lowercase, no spaces
- Make content platform-appropriate
- Be specific to the actual clip content, not generic
- TikTok: energetic, casual, Gen-Z friendly
- Instagram: slightly more polished, story-driven
- YouTube: keyword-optimized, descriptive`;

  const res = await fetch(CLAUDE_API, {
    method: 'POST',
    headers: {
      'Content-Type':      'application/json',
      'x-api-key':         process.env.ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model:      'claude-haiku-4-5-20251001',
      max_tokens: 1000,
      messages:   [{ role: 'user', content: prompt }],
    }),
  });

  const data = await res.json();
  if (data.error) throw new Error(`Claude API: ${data.error.message}`);

  const raw = data.content[0].text.trim();

  // Parse JSON — strip any accidental markdown fences
  try {
    const clean = raw.replace(/^```json\s*/i, '').replace(/```\s*$/, '').trim();
    return JSON.parse(clean);
  } catch {
    // If JSON parse fails return a structured fallback
    return buildFallback({ title, highlightReason, transcriptExcerpt });
  }
}

function buildFallback({ title, highlightReason }) {
  const reason = highlightReason || title || 'This moment';
  return {
    title: reason.slice(0, 60),
    tiktok: {
      caption: `${reason} 🔥 You won't believe what happens next`,
      hashtags: ['fyp','viral','trending','shorts','reels','foryou','foryoupage','viral','trending','content','creator','video','clip','mustwatch','share'],
    },
    instagram: {
      caption: `${reason}. This is the moment everyone's talking about. What do you think — did you see this coming?`,
      hashtags: ['reels','instareels','viral','trending','explore','instagood','content','creator','highlights','video','shortsvideo','trending','fyp','foryou','share'],
    },
    youtube: {
      title: `${reason.slice(0, 55)} #Shorts`,
      description: `${reason}. Watch till the end — this one is wild. Like and subscribe for more clips like this.`,
    },
    hooks: [
      `Wait... did that actually just happen? 👀`,
      `Nobody talks about this moment enough.`,
      `POV: You just witnessed something unforgettable.`,
    ],
  };
}