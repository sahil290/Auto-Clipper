# Auto Clipper — Complete Production Engineering Plan

> **A solo-developer SaaS for converting long videos into viral short clips.**
> 100% free & open-source tools. Zero paid APIs.

---

## Table of Contents

1. [System Architecture](#1-system-architecture)
2. [Folder Structure](#2-folder-structure)
3. [Database Schema](#3-database-schema)
4. [Backend API Routes](#4-backend-api-routes)
5. [FFmpeg Commands Reference](#5-ffmpeg-commands-reference)
6. [Viral Moment Detection](#6-viral-moment-detection)
7. [Queue System](#7-queue-system)
8. [Deployment Plan](#8-deployment-plan)
9. [Example Backend Code](#9-example-backend-code)
10. [Optimization for Long Videos](#10-optimization-for-long-videos)

---

## 1. System Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                     BROWSER / CLIENT                         │
│   Next.js 14 · Tailwind CSS · SSE polling for job status    │
└───────────────────────────┬─────────────────────────────────┘
                            │ HTTPS
                            ▼
┌─────────────────────────────────────────────────────────────┐
│                   EXPRESS API SERVER (Node.js)               │
│   /api/auth  /api/jobs  /api/clips  /api/uploads            │
│   JWT Auth · Rate Limiting · Multer (file uploads)          │
└───────┬───────────────────────────┬─────────────────────────┘
        │ SQL                       │ BullMQ enqueue
        ▼                           ▼
┌──────────────┐          ┌──────────────────┐
│  PostgreSQL  │          │      Redis        │
│  (jobs,      │          │  (job queue +     │
│   clips,     │          │   progress state) │
│   users,     │          └────────┬─────────┘
│   transcripts│                   │ dequeue
└──────────────┘                   ▼
                          ┌──────────────────────────────────┐
                          │       VIDEO PROCESSING WORKER    │
                          │                                  │
                          │  1. yt-dlp  → download video    │
                          │  2. FFmpeg  → extract WAV audio │
                          │  3. Whisper → transcribe audio  │
                          │  4. Analyzer→ score segments    │
                          │  5. FFmpeg  → cut raw clips     │
                          │  6. FFmpeg  → convert to 9:16   │
                          │  7. FFmpeg  → burn subtitles    │
                          │  8. FFmpeg  → generate thumbs   │
                          └──────────────────────────────────┘
                                        │
                                        ▼
                          ┌──────────────────────────────────┐
                          │  Local Storage / Cloudflare R2   │
                          │  /outputs/{userId}/{jobId}/      │
                          │  clip_1_42s_final.mp4            │
                          │  clip_1_42s_thumb.jpg            │
                          │  clip_1_42s.srt                  │
                          └──────────────────────────────────┘
```

### Component Responsibilities

| Component | Role | Technology |
|-----------|------|------------|
| Frontend | UI, upload, preview, download | Next.js 14, Tailwind |
| API Server | Auth, job management, file serving | Express.js, Node 20 |
| Worker | All video processing | Node.js + Python subprocess |
| Queue | Job scheduling, retry, progress | Redis + BullMQ |
| Transcriber | Speech-to-text | faster-whisper (Python) |
| Video Tools | Cut, encode, subtitle | FFmpeg 6+ |
| Downloader | YouTube and other sources | yt-dlp |
| Database | Persistence, job state | PostgreSQL 16 |
| Storage | Video/clip files | Local disk / Cloudflare R2 |

---

## 2. Folder Structure

```
auto-clipper/
├── docker-compose.yml
├── .env.example
│
├── backend/
│   ├── Dockerfile
│   ├── Dockerfile.worker
│   ├── package.json
│   ├── scripts/
│   │   └── transcribe.py          ← faster-whisper Python script
│   └── src/
│       ├── app.js                 ← Express server entry point
│       ├── schema.sql             ← PostgreSQL schema
│       ├── routes/
│       │   ├── jobs.js            ← Job CRUD + submission
│       │   ├── clips.js           ← Clip management + download
│       │   ├── auth.js            ← Register / login / JWT
│       │   └── uploads.js         ← Multipart file upload
│       ├── workers/
│       │   ├── queues.js          ← BullMQ queue init
│       │   └── videoWorker.js     ← Main processing pipeline
│       ├── services/
│       │   ├── downloader.js      ← yt-dlp wrapper
│       │   ├── ffmpeg.js          ← All FFmpeg operations
│       │   ├── whisper.js         ← Transcription service
│       │   ├── analyzer.js        ← Viral moment detection
│       │   └── clipper.js         ← Clip generation orchestrator
│       ├── middleware/
│       │   ├── auth.js            ← JWT verification
│       │   ├── validate.js        ← Zod request validation
│       │   └── errorHandler.js    ← Global error handler
│       └── utils/
│           ├── db.js              ← pg Pool singleton
│           └── logger.js          ← Structured logger
│
├── frontend/
│   ├── Dockerfile
│   ├── package.json
│   ├── next.config.js
│   ├── tailwind.config.js
│   └── app/
│       ├── layout.jsx
│       ├── page.jsx               ← Landing / login
│       └── dashboard/
│           └── page.jsx           ← Main dashboard
│   └── components/
│       ├── ui/                    ← Shared UI (buttons, modals)
│       ├── upload/
│       │   └── NewJobModal.jsx    ← Submit job modal
│       └── clips/
│           ├── JobCard.jsx        ← Job status card
│           └── ClipGrid.jsx       ← Clip preview grid
│
└── storage/                       ← Created at runtime
    ├── jobs/                      ← Per-job working files (cleaned after)
    │   └── {jobId}/
    │       ├── source.mp4
    │       ├── audio.wav
    │       └── transcript.json
    └── outputs/                   ← Final clips (permanent)
        └── {userId}/
            └── {jobId}/
                ├── clip_1_42s_raw.mp4
                ├── clip_1_42s_vertical.mp4
                ├── clip_1_42s_final.mp4    ← With burnt subtitles
                ├── clip_1_42s.srt
                └── clip_1_42s_thumb.jpg
```

---

## 3. Database Schema

Five tables, designed for simplicity and future extensibility.

### `users`
Stores accounts. Extend with OAuth later.
```sql
id, email, password_hash, plan (free/pro/team), created_at
```

### `jobs`
One row per submitted video. Tracks the full lifecycle.
```sql
id, user_id, source_type, source_url, source_path
title, duration_seconds, language
status (pending → downloading → transcribing → ... → done/failed)
progress (0–100), error_message
audio_path, transcript_path, bull_job_id
```

**Status flow:**
```
pending → downloading → extracting_audio → transcribing
       → analyzing → clipping → encoding → done
                                         ↘ failed (any step)
```

### `clips`
One row per generated clip. Stores scoring and file paths.
```sql
id, job_id, user_id
start_seconds, end_seconds, duration_seconds (computed)
viral_score (0–100), score_breakdown (JSONB), highlight_reason
transcript_excerpt, word_timestamps (JSONB)
clip_path, clip_vertical_path, subtitle_path, thumbnail_path
storage_url, file_size_bytes
is_favorite, is_published, custom_title
```

### `transcripts`
Full Whisper output stored as JSONB for reuse.
```sql
id, job_id, full_text, language
segments (JSONB array of {id, start, end, text, words:[{word,start,end}]})
```

### `processing_logs`
Debug trail for every step.
```sql
id, job_id, step, message, level (info/warn/error), metadata (JSONB)
```

---

## 4. Backend API Routes

```
POST   /api/auth/register           Register new user
POST   /api/auth/login              Get JWT token

POST   /api/jobs                    Submit new job (YouTube URL or upload_id)
GET    /api/jobs                    List user's jobs (paginated)
GET    /api/jobs/:id                Get job + its clips
GET    /api/jobs/:id/status         Lightweight status polling
DELETE /api/jobs/:id                Cancel/delete job

GET    /api/clips/:jobId            Get all clips for a job
PATCH  /api/clips/:id               Update clip (title, favorite, published)
DELETE /api/clips/:id               Delete a clip

POST   /api/uploads                 Upload video file (multipart)
                                    Returns { id, filename, size }

GET    /health                      Health check
GET    /outputs/...                 Static file serving for clips (dev)
```

### POST /api/jobs — Request Body
```json
{
  "source_type": "youtube",
  "source_url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
  "language": "en",
  "clip_count": 5
}
```

### GET /api/jobs/:id — Response
```json
{
  "id": "uuid",
  "title": "My Podcast Episode 42",
  "status": "done",
  "progress": 100,
  "duration_seconds": 3600,
  "clips": [
    {
      "id": "uuid",
      "start_seconds": 182.4,
      "end_seconds": 217.1,
      "viral_score": 87,
      "highlight_reason": "Keywords: secret, never told · High WPM: 168",
      "score_breakdown": { "keywords": 27, "energy": 21, "sentiment": 18, "structure": 15, "pacing": 6 },
      "transcript_excerpt": "And the secret that nobody talks about is...",
      "clip_vertical_path": "/outputs/uid/jid/clip_1_182s_final.mp4",
      "thumbnail_path": "/outputs/uid/jid/clip_1_182s_thumb.jpg",
      "duration_seconds": 34.7
    }
  ]
}
```

---

## 5. FFmpeg Commands Reference

### 5a. Extract Audio for Whisper
```bash
ffmpeg -i source.mp4 \
  -vn \                    # no video
  -acodec pcm_s16le \      # uncompressed PCM (Whisper requirement)
  -ar 16000 \              # 16kHz sample rate
  -ac 1 \                  # mono
  -y audio.wav
```

### 5b. Cut a Clip (frame-accurate)
```bash
ffmpeg \
  -ss 182.4 \              # seek BEFORE -i = fast seek
  -to 217.1 \
  -i source.mp4 \
  -c:v libx264 \
  -crf 18 \                # near-lossless quality
  -preset fast \
  -c:a aac -b:a 128k \
  -movflags +faststart \   # web streaming optimization
  -y clip_raw.mp4
```

### 5c. Convert to 9:16 Vertical (Blur Pillarbox)
```bash
ffmpeg -i clip_raw.mp4 \
  -filter_complex "
    [0:v]split=2[original][bg];
    [bg]scale=1080:1920:force_original_aspect_ratio=increase,
        crop=1080:1920,
        boxblur=luma_radius=20:luma_power=2[blurred];
    [original]scale=1080:-2[scaled];
    [blurred][scaled]overlay=(W-w)/2:(H-h)/2[out]
  " \
  -map [out] -map 0:a \
  -c:v libx264 -crf 20 -preset fast \
  -c:a aac -b:a 128k \
  -movflags +faststart \
  -y clip_vertical.mp4
```

### 5d. Burn Subtitles (TikTok Style)
```bash
ffmpeg -i clip_vertical.mp4 \
  -vf "subtitles='clip.srt':force_style='
    FontName=Arial,
    FontSize=22,
    PrimaryColour=&H00FFFFFF,
    OutlineColour=&H00000000,
    Outline=3,
    Shadow=1,
    Bold=-1,
    Alignment=2,
    MarginV=80
  '" \
  -c:v libx264 -crf 20 -preset fast \
  -c:a copy \
  -y clip_final.mp4
```

### 5e. Generate Thumbnail
```bash
ffmpeg \
  -ss 17.35 \              # middle of clip
  -i clip_final.mp4 \
  -vframes 1 \             # single frame
  -q:v 2 \                 # JPEG quality
  -vf scale=540:960 \      # half-res
  -y thumb.jpg
```

### 5f. GPU Acceleration (NVIDIA)
Replace `-c:v libx264` with `-c:v h264_nvenc` for 4-8x speedup:
```bash
ffmpeg -i input.mp4 -c:v h264_nvenc -preset fast -cq 20 output.mp4
```

---

## 6. Viral Moment Detection

### How it works (no LLM needed)

The analyzer uses a **multi-signal scoring model** with 5 dimensions:

```
Total Score (0–100) = Keywords(30) + Energy(25) + Sentiment(20) + Structure(15) + Pacing(10)
```

#### Signal 1: Keyword Density (30pts)
A weighted lexicon of ~60 viral trigger phrases:
- **Story hooks:** "never told", "secret", "plot twist", "first time"
- **Emotion words:** "insane", "unbelievable", "shocking", "mind blown"
- **Advice signals:** "you should stop", "biggest mistake", "no one talks about"
- **Success/money:** "made a million", "lost everything", "passive income"

Each match adds its weight. Capped at 30.

#### Signal 2: Speech Energy (25pts)
- **Words per minute** > 160 = +15pts (fast, excited speech)
- **Exclamation marks** (each = +4pts, max 8)
- **ALL CAPS words** (each = +3pts, max 5)

#### Signal 3: Sentiment Intensity (20pts)
Simple word-list matching:
- Count positive words (great, love, amazing, success...)
- Count negative words (terrible, failed, disaster, wrong...)
- Higher intensity of *either* = higher score (controversy = engagement)

#### Signal 4: Structural Signals (15pts)
- Multiple questions in segment = +8pts ("But why? How? What if?")
- Numbered list language = +5pts ("First... Second... Third...")
- Contrast words = +4pts ("but", "however", "actually")
- Story structure = +4pts ("then", "suddenly", "realized")

#### Signal 5: Pacing Pattern (10pts)
Detects the **pause-burst** pattern (silence → rapid speech) which signals
emphasis and keeps viewers hooked:
- Dramatic pause > 1.5 seconds = +5pts
- Very fast average gap between words = +5pts

#### Deduplication
After scoring all 15-45s windows, overlapping clips are eliminated:
if two candidates share >50% of their time range, only the higher-scoring one is kept.

### Improving accuracy with a local LLM
For better results, optionally pipe the transcript through **Ollama** with a local model:
```bash
# Pull a small model
ollama pull mistral:7b

# In your analyzer, call:
POST http://localhost:11434/api/generate
{
  "model": "mistral:7b",
  "prompt": "Rank these transcript segments by virality score 0-100. Return JSON...",
  "stream": false
}
```
This replaces or augments the rule-based scorer with no API cost.

---

## 7. Queue System

### Why BullMQ over simple async?

1. **Persistence**: Jobs survive server restarts (stored in Redis)
2. **Retries**: Automatic retry with exponential backoff
3. **Concurrency**: Controlled parallelism (don't OOM on Whisper)
4. **Rate limiting**: Prevent resource exhaustion
5. **Progress tracking**: Real-time % updates to clients
6. **Priority queues**: Pro users can jump the queue later

### Queue Architecture

```
Producer (API Server)          Consumer (Worker)
────────────────────           ─────────────────
POST /api/jobs
  └─ videoQueue.add({         ← Worker.process()
       jobId,                     ├─ download (yt-dlp)
       source_url,                ├─ extract audio (ffmpeg)
       clip_count                 ├─ transcribe (whisper)
     })                           ├─ analyze (rule engine)
                                  ├─ cut clips (ffmpeg × N)
                                  ├─ encode vertical (ffmpeg × N)
                                  └─ burn subtitles (ffmpeg × N)
```

### Progress Updates (Polling)

Client polls `GET /api/jobs/:id/status` every 4 seconds.
Worker calls `bullJob.updateProgress(pct)` which the API can query:

```js
// In API route:
const bullJob = await videoQueue.getJob(job.bull_job_id);
const progress = await bullJob.progress;
```

Or use **Server-Sent Events** for real-time updates:
```js
// GET /api/jobs/:id/stream
res.setHeader('Content-Type', 'text/event-stream');
const interval = setInterval(async () => {
  const { rows: [j] } = await db.query('SELECT status,progress FROM jobs WHERE id=$1', [id]);
  res.write(`data: ${JSON.stringify(j)}\n\n`);
  if (['done','failed'].includes(j.status)) { clearInterval(interval); res.end(); }
}, 2000);
```

### Scaling the Worker

The worker is a **separate process/container** — scale independently:
```bash
# Run 3 worker instances for 3x throughput:
docker-compose up --scale worker=3
```
BullMQ handles the distribution automatically.

---

## 8. Deployment Plan (Zero Cost)

### Option A: Railway.app (Recommended for MVP)

Railway gives $5 free credit/month on the Hobby plan. Services:

| Service | Railway Config | Notes |
|---------|---------------|-------|
| PostgreSQL | Railway plugin | Free 1GB |
| Redis | Railway plugin | Free 256MB |
| API | Node.js service | 512MB RAM |
| Worker | Node.js service | 2GB RAM (for Whisper) |
| Frontend | Node.js service | 256MB RAM |

```bash
# Deploy:
railway login
railway init
railway up
```

### Option B: Render.com (Free Tier)

- **Web Service** (API): Free tier, 512MB RAM, spins down after 15min idle
- **Background Worker**: Free tier for job processing
- **PostgreSQL**: Free 1GB (90-day expiry — upgrade to $7/mo paid)
- **Redis**: Use Upstash Redis free tier (10,000 req/day)

### Option C: Fly.io (Best Performance/Price)

```bash
fly launch
fly scale memory 2048    # for Whisper on worker
fly deploy
```

- **fly.io** free: 3 shared VMs, 3GB storage
- Enough for a small SaaS

### Storage: Cloudflare R2

```
Free tier: 10GB storage, 1M Class A operations/month
Perfect for storing final video clips.
```

```js
// Upload to R2 using S3-compatible API (no cost):
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';

const r2 = new S3Client({
  region: 'auto',
  endpoint: `https://${ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY },
});

await r2.send(new PutObjectCommand({
  Bucket: R2_BUCKET_NAME,
  Key: `${userId}/${jobId}/clip_1_final.mp4`,
  Body: fs.createReadStream(localPath),
  ContentType: 'video/mp4',
}));
```

### CDN: Cloudflare Pages / Workers

- Connect your R2 bucket to a custom domain via Cloudflare
- Clips served from 200+ edge locations globally — fast previews for users

### Full Free Stack Summary

```
Frontend     → Vercel free tier (Next.js, unlimited)
API Server   → Railway / Render free tier
Worker       → Railway / Fly.io ($0 with free credits)
PostgreSQL   → Railway plugin / Supabase free (500MB)
Redis        → Upstash free (10k req/day)
Storage      → Cloudflare R2 (10GB free)
CDN          → Cloudflare (free)
─────────────────────────────────────────────────────
Total cost:  $0/month (up to ~100 videos/month)
```

---

## 9. Example Backend Code

### Auth Middleware
```js
// src/middleware/auth.js
import jwt from 'jsonwebtoken';

export function authenticate(req, res, next) {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'No token' });

  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Invalid token' });
  }
}
```

### Database Singleton
```js
// src/utils/db.js
import pg from 'pg';
const { Pool } = pg;

export const db = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 2_000,
});
```

### File Upload Route
```js
// src/routes/uploads.js
import multer from 'multer';
import path from 'path';
import { db } from '../utils/db.js';

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, './storage/uploads'),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${Date.now()}-${req.user.id}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 * 1024 }, // 5GB
  fileFilter: (req, file, cb) => {
    const allowed = ['.mp4', '.mov', '.mkv', '.avi', '.webm'];
    cb(null, allowed.includes(path.extname(file.originalname).toLowerCase()));
  },
});

uploadsRouter.post('/', upload.single('video'), async (req, res) => {
  const { rows: [upload] } = await db.query(`
    INSERT INTO uploads (user_id, original_name, file_path, file_size)
    VALUES ($1, $2, $3, $4) RETURNING id
  `, [req.user.id, req.file.originalname, req.file.path, req.file.size]);
  res.json({ id: upload.id, filename: req.file.originalname });
});
```

---

## 10. Optimization for Long Videos (1–3 Hours)

### The Problem
A 3-hour video creates a ~2GB source file and a ~500MB WAV audio file.
Whisper `small` model takes ~25 minutes on CPU. FFmpeg cuts are fast but
generating 5+ clips with encoding takes 5-10 minutes each.

### Strategy 1: Chunked Whisper Processing
Split the WAV into 10-minute segments and transcribe in parallel:
```python
# In transcribe.py, add chunking:
from pydub import AudioSegment

def transcribe_chunked(audio_path, model, chunk_minutes=10):
    audio = AudioSegment.from_wav(audio_path)
    chunk_ms = chunk_minutes * 60 * 1000
    chunks = [audio[i:i+chunk_ms] for i in range(0, len(audio), chunk_ms)]
    
    results = []
    for i, chunk in enumerate(chunks):
        chunk_path = f"/tmp/chunk_{i}.wav"
        chunk.export(chunk_path, format="wav")
        offset = i * chunk_minutes * 60
        # Transcribe chunk, adjust timestamps by offset
        segments = transcribe_single(chunk_path, model)
        for seg in segments:
            seg['start'] += offset
            seg['end'] += offset
        results.extend(segments)
    return results
```

### Strategy 2: VAD Pre-filtering
Use Whisper's built-in Voice Activity Detection to skip silence:
```python
# Already enabled in our transcribe.py:
vad_filter=True,
vad_parameters=dict(min_silence_duration_ms=500)
# This skips silence, reducing effective transcription time by 20-40%
```

### Strategy 3: Faster Model on GPU
If you have an NVIDIA GPU with 8GB VRAM:
```bash
WHISPER_MODEL=large-v3
WHISPER_DEVICE=cuda
```
Transcription time drops from 25 min → 3 min for a 3-hour video.

### Strategy 4: Reuse Transcripts
If the same video is submitted again (or re-processed), the transcript
is cached in the `transcripts` table — skip re-transcription entirely.
```js
const existing = await db.query('SELECT * FROM transcripts WHERE job_id = $1', [jobId]);
if (existing.rows.length) return normalizeTranscript(existing.rows[0]);
```

### Strategy 5: Parallel Clip Encoding
Instead of processing clips sequentially, use `Promise.allSettled`:
```js
// In clipper.js, replace sequential loop with parallel:
await Promise.allSettled(
  candidates.map((clip, i) => generateSingleClip(clip, i, ...))
);
```
On a 4-core machine, this cuts clip generation time by ~3x.

### Strategy 6: Hardware Encoder for FFmpeg
```js
// Auto-detect best available encoder (from ffmpeg.js):
const encoder = await getVideoEncoder();
// Returns: 'h264_nvenc' | 'h264_videotoolbox' | 'h264_vaapi' | 'libx264'
```

### Strategy 7: Progressive Job Updates
Don't wait for all clips to finish — save each clip to DB as it completes.
The frontend can show "2/5 clips ready" while encoding continues.

### Memory Budget for a 3-Hour Video

| Process | RAM Usage |
|---------|-----------|
| Node.js API | ~150MB |
| Whisper small (CPU) | ~1.8GB |
| Whisper medium (CPU) | ~3.5GB |
| Whisper large-v3 (GPU) | ~6GB VRAM |
| FFmpeg encoding | ~200-400MB per instance |
| PostgreSQL | ~256MB |
| Redis | ~64MB |
| **Total (small model, 1 job)** | **~2.5GB RAM** |
| **Total (small model, 2 concurrent)** | **~4.5GB RAM** |

**Recommendation:** 4-8GB RAM VPS for 1-2 concurrent jobs.

### Cleanup Strategy
After a job is done, clean up large intermediate files:
```js
await fs.rm(path.join(workDir, 'audio.wav'), { force: true });   // 500MB freed
await fs.rm(path.join(workDir, 'source.mp4'), { force: true });  // 1-3GB freed
// Keep: transcript.json (tiny) + final clips in /outputs/
```

---

## Quick Start

```bash
# 1. Clone and configure
cp .env.example .env
# Edit .env with your values

# 2. Start all services
docker-compose up -d

# 3. Verify everything is running
docker-compose ps
curl http://localhost:4000/health

# 4. Install Python dependencies (in worker container)
docker-compose exec worker pip install faster-whisper

# 5. Pre-download Whisper model
docker-compose exec worker python3 -c "
from faster_whisper import WhisperModel
WhisperModel('small', device='cpu')
print('Model ready')
"

# 6. Open the app
open http://localhost:3000
```

---

## Scaling Roadmap

When you're ready to scale beyond the free tier:

| Stage | Users | Changes |
|-------|-------|---------|
| MVP | 1–100 | Single VPS, local storage, free tier DBs |
| Growth | 100–1k | Separate worker VPS, R2 storage, Postgres paid plan |
| Scale | 1k–10k | Multiple workers, GPU instance for Whisper, Redis cluster |
| Enterprise | 10k+ | Kubernetes, GPU farm, CDN, dedicated Postgres |

The queue-based architecture means all scaling is additive — just deploy more workers.

---

*Built with ❤️ using FFmpeg, yt-dlp, faster-whisper, BullMQ, and Next.js.*
*Total cost to run for a solo developer: $0/month.*
