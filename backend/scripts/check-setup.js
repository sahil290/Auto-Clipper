#!/usr/bin/env node
// backend/scripts/check-setup.js
// Run with: npm run check

import 'dotenv/config';
import pg from 'pg';
import { createClient } from 'redis';
import { execa } from 'execa';

let allGood = true;
function ok(label)       { console.log(`  ✅  ${label}`); }
function fail(label, err) { console.log(`  ❌  ${label}: ${err}`); allGood = false; }
function warn(label, msg) { console.log(`  ⚠️   ${label}: ${msg}`); }

console.log('\n🔍 Auto Clipper — Setup Check\n');

// ── Env vars ──────────────────────────────────────────────
console.log('Environment variables:');
if (process.env.DATABASE_URL) ok('DATABASE_URL is set');
else fail('DATABASE_URL', 'NOT SET — check your .env file');

if (process.env.JWT_SECRET) ok('JWT_SECRET is set');
else fail('JWT_SECRET', 'NOT SET — check your .env file');

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32)
  warn('JWT_SECRET', 'should be at least 32 characters long');

// ── PostgreSQL ────────────────────────────────────────────
console.log('\nPostgreSQL:');
try {
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  const { rows } = await client.query(
    `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name`
  );
  const tables = rows.map(r => r.table_name);
  for (const t of ['users', 'jobs', 'clips', 'transcripts', 'uploads', 'processing_logs']) {
    if (tables.includes(t)) ok(`table "${t}" exists`);
    else fail(`table "${t}"`, 'MISSING — run: npm run migrate');
  }
  await client.end();
} catch (err) {
  fail('Cannot connect to PostgreSQL', err.message);
}

// ── Redis ─────────────────────────────────────────────────
console.log('\nRedis:');
try {
  const redis = createClient({
    socket: { host: process.env.REDIS_HOST || 'localhost', port: parseInt(process.env.REDIS_PORT || '6379') }
  });
  await redis.connect();
  await redis.ping();
  ok('Redis connection successful');
  await redis.disconnect();
} catch (err) {
  warn('Redis', err.message + ' — job queue disabled until Redis is running');
}

// ── System Tools ──────────────────────────────────────────
console.log('\nSystem tools:');
try {
  const { stdout } = await execa('ffmpeg', ['-version']);
  ok(`FFmpeg: ${stdout.split('\n')[0].substring(0, 60)}`);
} catch { fail('FFmpeg', 'not found — install from ffmpeg.org'); }

try {
  const { stdout } = await execa('yt-dlp', ['--version']);
  ok(`yt-dlp: ${stdout.trim()}`);
} catch { fail('yt-dlp', 'not found — install from github.com/yt-dlp/yt-dlp'); }

try {
  await execa('python3', ['-c', 'import faster_whisper']);
  ok('faster-whisper Python package installed');
} catch { fail('faster-whisper', 'run: pip install faster-whisper'); }

// ── Summary ───────────────────────────────────────────────
console.log('\n' + '─'.repeat(40));
if (allGood) console.log('✅  All checks passed — ready to run!\n');
else { console.log('❌  Fix the issues above, then try again.\n'); process.exit(1); }