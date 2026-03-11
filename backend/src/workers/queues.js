// backend/src/workers/queues.js
// ============================================================
// BullMQ Queue Setup
// Redis connection + queue definitions
// ============================================================

import { Queue } from 'bullmq';

export const redisConnection = {
  host: process.env.REDIS_HOST ?? 'localhost',
  port: parseInt(process.env.REDIS_PORT ?? '6379'),
  password: process.env.REDIS_PASSWORD ?? undefined,
  maxRetriesPerRequest: null, // required for BullMQ
};

export let videoQueue;

export async function initQueues() {
  videoQueue = new Queue('video-processing', {
    connection: redisConnection,
    defaultJobOptions: {
      attempts: 2,
      backoff: { type: 'exponential', delay: 10_000 },
      removeOnComplete: { count: 100, age: 24 * 3600 },
      removeOnFail: { count: 50 },
    },
  });

  console.log('✅ BullMQ queues initialized');
}
