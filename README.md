# Auto Clipper

Convert long YouTube videos or uploads into viral 9:16 short clips automatically.

**Stack:** Next.js · Express · PostgreSQL · Redis · BullMQ · faster-whisper · FFmpeg · yt-dlp

---

## Quick Start

### Prerequisites

- Docker & Docker Compose
- (Optional) NVIDIA GPU for faster transcription

### 1. Configure environment

```bash
cp .env.example .env
# Edit .env — at minimum set JWT_SECRET and POSTGRES_PASSWORD
```

### 2. Start all services

```bash
docker-compose up -d
```

### 3. Pre-download Whisper model (first run only)

```bash
docker-compose exec worker python3 -c \
  "from faster_whisper import WhisperModel; WhisperModel('small', device='cpu'); print('Ready')"
```

### 4. Open the app

- Frontend: http://localhost:3000
- API:      http://localhost:4000
- Health:   http://localhost:4000/health

---

## Services

| Service    | Port | Description                        |
|------------|------|------------------------------------|
| frontend   | 3000 | Next.js UI                         |
| api        | 4000 | Express REST API                   |
| worker     | —    | BullMQ video processing worker     |
| postgres   | 5432 | PostgreSQL database                |
| redis      | 6379 | Queue & cache                      |

---

## Development (without Docker)

```bash
# Terminal 1 — Start Postgres & Redis only
docker-compose up postgres redis -d

# Terminal 2 — Backend API
cd backend
npm install
cp ../.env.example .env   # fill in DATABASE_URL etc.
npm run dev

# Terminal 3 — Worker
cd backend
npm run worker

# Terminal 4 — Frontend
cd frontend
npm install
npm run dev
```

---

## Whisper Models

| Model    | Size   | Speed (CPU) | Accuracy |
|----------|--------|-------------|----------|
| tiny     | 40MB   | ~5 min/hr   | Low      |
| small    | 240MB  | ~25 min/hr  | Good ✓   |
| medium   | 770MB  | ~60 min/hr  | Better   |
| large-v3 | 3GB    | ~3 min/hr*  | Best     |

*With NVIDIA GPU. Set `WHISPER_DEVICE=cuda` in `.env`.

---

## Scaling Workers

```bash
# Run 3 parallel video processing workers
docker-compose up --scale worker=3
```

---

## Deployment (Free Tier)

| Service    | Provider                  | Free Limit        |
|------------|---------------------------|-------------------|
| Frontend   | Vercel                    | Unlimited         |
| API        | Railway / Render          | $5 credit/mo      |
| Worker     | Railway / Fly.io          | Free tier         |
| PostgreSQL | Railway plugin / Supabase | 500MB–1GB         |
| Redis      | Upstash                   | 10k req/day       |
| Storage    | Cloudflare R2             | 10GB free         |

See `docs/ENGINEERING_PLAN.md` for the full deployment guide.
