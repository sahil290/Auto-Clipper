# backend/Dockerfile
# ============================================================
# Auto Clipper Backend
# Node.js API + Python (faster-whisper) + ffmpeg + yt-dlp
# ============================================================

FROM node:20-slim AS base

# Install system dependencies
RUN apt-get update && apt-get install -y --no-install-recommends \
    # FFmpeg
    ffmpeg \
    # Python for Whisper
    python3 \
    python3-pip \
    python3-dev \
    # yt-dlp
    curl \
    # Build tools for Python packages
    build-essential \
    # Cleanup
    && rm -rf /var/lib/apt/lists/*

# Install yt-dlp (keep updated)
RUN curl -L https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp -o /usr/local/bin/yt-dlp \
    && chmod +x /usr/local/bin/yt-dlp

# Install Python dependencies for Whisper
# faster-whisper uses CTranslate2 for efficient inference
RUN pip3 install --break-system-packages \
    faster-whisper==1.0.1 \
    # Optional: for GPU support
    # torch --index-url https://download.pytorch.org/whl/cu118
    && pip3 cache purge

# Set working directory
WORKDIR /app

# Install Node dependencies
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# Copy source
COPY . .

# Create storage directories
RUN mkdir -p /app/storage/jobs /app/storage/outputs /app/storage/uploads

# Pre-download Whisper model (optional; speeds up first run)
# ARG WHISPER_MODEL=small
# RUN python3 -c "from faster_whisper import WhisperModel; WhisperModel('${WHISPER_MODEL}', device='cpu')"

EXPOSE 4000

CMD ["node", "src/app.js"]
