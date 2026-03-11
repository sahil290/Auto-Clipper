// backend/src/services/instagram.js
// Instagram Graph API — post Reels with scheduling support
// Docs: https://developers.facebook.com/docs/instagram-api/guides/content-publishing

const BASE = 'https://graph.instagram.com/v21.0';

function getToken() {
  return process.env.INSTAGRAM_ACCESS_TOKEN;
}

function getIgUserId() {
  return process.env.INSTAGRAM_USER_ID;
}

// ── Step 1: Create media container ───────────────────────
// Returns a container ID that needs to be published
export async function createReelContainer({ videoUrl, caption, scheduleTime = null }) {
  const userId = getIgUserId();
  const token  = getToken();

  if (!userId || !token) {
    throw new Error('Instagram not configured. Set INSTAGRAM_ACCESS_TOKEN and INSTAGRAM_USER_ID in .env');
  }

  const params = new URLSearchParams({
    media_type:   'REELS',
    video_url:    videoUrl,
    caption:      caption,
    share_to_feed: 'true',
    access_token: token,
  });

  // Schedule if time provided (must be 10min–75days in future, Unix timestamp)
  if (scheduleTime) {
    params.set('publish_type', 'SCHEDULED');
    params.set('scheduled_publish_time', String(Math.floor(scheduleTime / 1000)));
  }

  const res = await fetch(`${BASE}/${userId}/media`, {
    method: 'POST',
    body:   params,
  });

  const data = await res.json();
  if (data.error) throw new Error(`Instagram API: ${data.error.message}`);

  console.log(`[instagram] Container created: ${data.id}`);
  return data.id; // containerId
}

// ── Step 2: Poll until container is ready ────────────────
// Instagram processes the video server-side — takes 30s–5min
export async function waitForContainer(containerId, maxWaitMs = 300_000) {
  const token    = getToken();
  const start    = Date.now();
  const interval = 5000; // poll every 5s

  while (Date.now() - start < maxWaitMs) {
    const res  = await fetch(
      `${BASE}/${containerId}?fields=status_code,status&access_token=${token}`
    );
    const data = await res.json();

    console.log(`[instagram] Container ${containerId} status: ${data.status_code}`);

    if (data.status_code === 'FINISHED') return true;
    if (data.status_code === 'ERROR')    throw new Error(`Instagram processing failed: ${data.status}`);

    // Still processing (IN_PROGRESS / PUBLISHED)
    await new Promise(r => setTimeout(r, interval));
  }

  throw new Error('Instagram container processing timed out after 5 minutes');
}

// ── Step 3: Publish the container ────────────────────────
export async function publishContainer(containerId) {
  const userId = getIgUserId();
  const token  = getToken();

  const res = await fetch(`${BASE}/${userId}/media_publish`, {
    method: 'POST',
    body:   new URLSearchParams({
      creation_id:  containerId,
      access_token: token,
    }),
  });

  const data = await res.json();
  if (data.error) throw new Error(`Instagram publish failed: ${data.error.message}`);

  console.log(`[instagram] Published! Media ID: ${data.id}`);
  return data.id; // Instagram post ID
}

// ── Step 4: Get post URL ──────────────────────────────────
export async function getPostUrl(mediaId) {
  const token = getToken();
  const res   = await fetch(
    `${BASE}/${mediaId}?fields=permalink&access_token=${token}`
  );
  const data = await res.json();
  return data.permalink ?? null;
}

// ── Full flow: schedule a reel ────────────────────────────
export async function scheduleReel({ videoUrl, caption, scheduleTime }) {
  const containerId = await createReelContainer({ videoUrl, caption, scheduleTime });
  // For scheduled posts Instagram processes async — no need to wait
  return { containerId };
}

// ── Full flow: post immediately ───────────────────────────
export async function postReelNow({ videoUrl, caption }) {
  const containerId = await createReelContainer({ videoUrl, caption });
  await waitForContainer(containerId);
  const mediaId  = await publishContainer(containerId);
  const permalink = await getPostUrl(mediaId);
  return { mediaId, permalink };
}

// ── Generate AI caption + hashtags ───────────────────────
export async function generateCaption({ title, highlightReason, transcriptExcerpt }) {
  // Call Claude API to generate Instagram caption
  const prompt = `Generate an Instagram Reels caption for a sports highlight clip.

Video context:
- Title: ${title || 'Sports highlight'}
- Highlight: ${highlightReason || ''}
- Transcript excerpt: ${transcriptExcerpt || ''}

Write a punchy, engaging caption (2-3 sentences max) followed by 10-15 relevant hashtags.
Format: [caption text]

[hashtags]

Keep it energetic and suitable for Instagram Reels. No emojis in hashtags.`;

  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method:  'POST',
    headers: {
      'Content-Type':      'application/json',
      'x-api-key':         process.env.ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model:      'claude-haiku-4-5-20251001', // fast + cheap for caption generation
      max_tokens: 300,
      messages:   [{ role: 'user', content: prompt }],
    }),
  });

  const data = await res.json();
  if (data.error) throw new Error(`Claude API: ${data.error.message}`);

  return data.content[0].text.trim();
}

// ── Check if Instagram is configured ─────────────────────
export function isInstagramConfigured() {
  return !!(process.env.INSTAGRAM_ACCESS_TOKEN && process.env.INSTAGRAM_USER_ID);
}