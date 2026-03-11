#!/usr/bin/env python3
"""
Auto Clipper - Whisper Transcription Script
Uses faster-whisper for efficient local transcription.

Install:
    pip install faster-whisper

Usage:
    python3 transcribe.py \
        --audio /path/to/audio.wav \
        --model small \
        --device cpu \
        --language en \
        --output /path/to/transcript.json

Models (download on first use, cached in ~/.cache/huggingface):
    tiny    ~40MB  — fastest, low accuracy
    small   ~240MB — good balance (RECOMMENDED for most machines)
    medium  ~770MB — better accuracy, slower
    large-v3 ~3GB  — best accuracy, requires 8GB+ RAM
    
Devices:
    cpu    — Works everywhere (slow for large models)
    cuda   — NVIDIA GPU (4-8x faster)
    auto   — auto-detect best device
"""

import argparse
import json
import sys
import time
from pathlib import Path

def main():
    parser = argparse.ArgumentParser(description='Transcribe audio using faster-whisper')
    parser.add_argument('--audio',    required=True,  help='Path to audio file (.wav)')
    parser.add_argument('--model',    default='small', help='Whisper model size')
    parser.add_argument('--device',   default='cpu',   help='Device: cpu, cuda, or auto')
    parser.add_argument('--language', default='en',    help='Language code (e.g. en, es, fr)')
    parser.add_argument('--output',   required=True,   help='Output JSON path')
    args = parser.parse_args()

    audio_path = Path(args.audio)
    if not audio_path.exists():
        print(f"Error: Audio file not found: {audio_path}", file=sys.stderr)
        sys.exit(1)

    print(f"Loading Whisper model: {args.model} on {args.device}", file=sys.stderr)
    
    try:
        from faster_whisper import WhisperModel
    except ImportError:
        print("Error: faster-whisper not installed. Run: pip install faster-whisper", file=sys.stderr)
        sys.exit(1)

    start = time.time()

    # Load model
    # compute_type options:
    #   "int8"      — quantized, fastest, small accuracy loss (use on CPU)
    #   "float16"   — half precision, best for CUDA GPUs
    #   "float32"   — full precision, slowest but most accurate
    compute_type = "int8" if args.device == "cpu" else "float16"
    
    model = WhisperModel(
        args.model,
        device=args.device,
        compute_type=compute_type,
    )

    print(f"Model loaded in {time.time() - start:.1f}s. Starting transcription...", file=sys.stderr)

    # Transcribe with word-level timestamps
    # Key options:
    #   word_timestamps=True   — essential for SRT generation and clip timing
    #   vad_filter=True        — Voice Activity Detection: skip silence (faster)
    #   beam_size=5            — search width (higher = better but slower)
    #   condition_on_prev=True — use prior context for continuity
    segments_gen, info = model.transcribe(
        str(audio_path),
        language=args.language if args.language != 'auto' else None,
        word_timestamps=True,
        vad_filter=True,
        vad_parameters=dict(
            min_silence_duration_ms=500,
            speech_pad_ms=200,
        ),
        beam_size=5,
        condition_on_previous_text=True,
    )

    print(f"Detected language: {info.language} (confidence: {info.language_probability:.2f})", file=sys.stderr)

    # Consume generator (this is where actual work happens)
    segments_out = []
    total_duration = info.duration

    for seg in segments_gen:
        # Print progress to stderr
        pct = int((seg.end / total_duration) * 100) if total_duration > 0 else 0
        print(f"\rTranscribing... {pct}%", end='', file=sys.stderr, flush=True)
        
        words = []
        if seg.words:
            words = [
                {
                    "word":        w.word,
                    "start":       round(w.start, 3),
                    "end":         round(w.end, 3),
                    "probability": round(w.probability, 3),
                }
                for w in seg.words
            ]

        segments_out.append({
            "id":    seg.id,
            "start": round(seg.start, 3),
            "end":   round(seg.end, 3),
            "text":  seg.text.strip(),
            "words": words,
        })

    print(f"\nTranscription complete in {time.time() - start:.1f}s", file=sys.stderr)
    print(f"Total segments: {len(segments_out)}", file=sys.stderr)

    result = {
        "language":  info.language,
        "duration":  round(info.duration, 2),
        "segments":  segments_out,
    }

    output_path = Path(args.output)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    
    with open(output_path, 'w', encoding='utf-8') as f:
        json.dump(result, f, indent=2, ensure_ascii=False)

    print(f"Transcript saved to: {output_path}", file=sys.stderr)

if __name__ == '__main__':
    main()
