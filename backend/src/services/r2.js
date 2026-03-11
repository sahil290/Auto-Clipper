// backend/src/services/r2.js
// Cloudflare R2 storage service using AWS S3-compatible API
// R2 is S3-compatible so we use @aws-sdk/client-s3

import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  DeleteObjectsCommand,
  ListObjectsV2Command,
} from '@aws-sdk/client-s3';
import fs from 'fs/promises';
import path from 'path';

function getClient() {
  const accountId = process.env.R2_ACCOUNT_ID;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;

  if (!accountId || !accessKeyId || !secretAccessKey) {
    throw new Error('R2 credentials not configured. Set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY in .env');
  }

  return new S3Client({
    region: 'auto',
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId, secretAccessKey },
  });
}

const BUCKET = () => process.env.R2_BUCKET ?? 'auto-clipper';
const PUBLIC_URL = () => process.env.R2_PUBLIC_URL?.replace(/\/$/, ''); // strip trailing slash

// ── Upload a file ─────────────────────────────────────────
// key = path inside bucket, e.g. "clips/userId/jobId/clip_1.mp4"
export async function uploadFile(localPath, key, contentType = 'video/mp4') {
  const client = getClient();
  const body = await fs.readFile(localPath);

  await client.send(new PutObjectCommand({
    Bucket: BUCKET(),
    Key:    key,
    Body:   body,
    ContentType: contentType,
  }));

  const url = `${PUBLIC_URL()}/${key}`;
  console.log(`[r2] Uploaded ${path.basename(localPath)} → ${url}`);
  return url;
}

// ── Delete a single file ──────────────────────────────────
export async function deleteFile(key) {
  const client = getClient();
  await client.send(new DeleteObjectCommand({ Bucket: BUCKET(), Key: key }));
  console.log(`[r2] Deleted ${key}`);
}

// ── Delete all files for a job ────────────────────────────
export async function deleteJobFiles(userId, jobId) {
  const client = getClient();
  const prefix = `clips/${userId}/${jobId}/`;

  // List all objects with this prefix
  const listed = await client.send(new ListObjectsV2Command({
    Bucket: BUCKET(),
    Prefix: prefix,
  }));

  if (!listed.Contents?.length) return;

  await client.send(new DeleteObjectsCommand({
    Bucket: BUCKET(),
    Delete: {
      Objects: listed.Contents.map(o => ({ Key: o.Key })),
    },
  }));

  console.log(`[r2] Deleted ${listed.Contents.length} files for job ${jobId}`);
}

// ── Build the R2 key for a clip file ─────────────────────
export function clipKey(userId, jobId, filename) {
  return `clips/${userId}/${jobId}/${filename}`;
}

// ── Check if R2 is configured ─────────────────────────────
export function isR2Configured() {
  return !!(
    process.env.R2_ACCOUNT_ID &&
    process.env.R2_ACCESS_KEY_ID &&
    process.env.R2_SECRET_ACCESS_KEY &&
    process.env.R2_PUBLIC_URL
  );
}