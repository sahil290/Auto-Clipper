-- ============================================================
-- Auto Clipper - PostgreSQL Schema
-- ============================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Users table
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  plan VARCHAR(20) DEFAULT 'free' CHECK (plan IN ('free', 'pro', 'team')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Jobs table: represents a single video processing request
CREATE TABLE jobs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,

  -- Input source
  source_type VARCHAR(20) NOT NULL CHECK (source_type IN ('youtube', 'upload')),
  source_url TEXT,                        -- YouTube URL if applicable
  source_filename VARCHAR(500),          -- Original filename if uploaded
  source_path TEXT,                      -- Local path to downloaded/uploaded file

  -- Metadata
  title VARCHAR(500),
  duration_seconds INTEGER,
  language VARCHAR(10) DEFAULT 'en',

  -- Status tracking
  status VARCHAR(30) DEFAULT 'pending' CHECK (status IN (
    'pending', 'downloading', 'extracting_audio', 'transcribing',
    'analyzing', 'clipping', 'encoding', 'done', 'failed'
  )),
  progress INTEGER DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
  error_message TEXT,

  -- Processing artifacts
  audio_path TEXT,
  transcript_path TEXT,

  -- Queue reference
  bull_job_id VARCHAR(255),

  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Clips table: each generated short clip
CREATE TABLE clips (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  job_id UUID REFERENCES jobs(id) ON DELETE CASCADE,
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,

  -- Timing
  start_seconds NUMERIC(10, 3) NOT NULL,
  end_seconds NUMERIC(10, 3) NOT NULL,
  duration_seconds NUMERIC(10, 3) GENERATED ALWAYS AS (end_seconds - start_seconds) STORED,

  -- AI scoring
  viral_score NUMERIC(5, 2),           -- 0-100 score from analysis
  score_breakdown JSONB,               -- { energy: 82, sentiment: 91, keywords: 75, ... }
  highlight_reason TEXT,               -- e.g. "High energy speech + keyword cluster"

  -- Transcript excerpt
  transcript_excerpt TEXT,
  word_timestamps JSONB,               -- array of { word, start, end } objects

  -- Output files
  clip_path TEXT,                      -- raw cut
  clip_vertical_path TEXT,             -- 9:16 encoded with subs
  subtitle_path TEXT,                  -- .srt or .ass file
  thumbnail_path TEXT,

  -- Storage
  storage_url TEXT,                    -- CDN or R2 URL when uploaded
  file_size_bytes BIGINT,

  -- User actions
  is_favorite BOOLEAN DEFAULT false,
  is_published BOOLEAN DEFAULT false,
  custom_title VARCHAR(300),

  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Transcripts table: word-level timestamps from Whisper
CREATE TABLE transcripts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  job_id UUID UNIQUE REFERENCES jobs(id) ON DELETE CASCADE,
  full_text TEXT NOT NULL,
  language VARCHAR(10),
  -- Store full Whisper output: array of segments [{id, start, end, text, words:[]}]
  segments JSONB NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Processing logs (for debugging & monitoring)
CREATE TABLE processing_logs (
  id BIGSERIAL PRIMARY KEY,
  job_id UUID REFERENCES jobs(id) ON DELETE CASCADE,
  step VARCHAR(50) NOT NULL,
  message TEXT,
  level VARCHAR(10) DEFAULT 'info' CHECK (level IN ('info', 'warn', 'error')),
  metadata JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- Indexes
-- ============================================================
CREATE INDEX idx_jobs_user_id ON jobs(user_id);
CREATE INDEX idx_jobs_status ON jobs(status);
CREATE INDEX idx_jobs_created_at ON jobs(created_at DESC);
CREATE INDEX idx_clips_job_id ON clips(job_id);
CREATE INDEX idx_clips_user_id ON clips(user_id);
CREATE INDEX idx_clips_viral_score ON clips(viral_score DESC);
CREATE INDEX idx_processing_logs_job_id ON processing_logs(job_id);

-- ============================================================
-- Updated_at trigger
-- ============================================================
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_jobs_updated_at
  BEFORE UPDATE ON jobs
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER trg_clips_updated_at
  BEFORE UPDATE ON clips
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
