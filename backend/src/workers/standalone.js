// backend/src/workers/standalone.js
// Runs ONLY the video processing worker — no HTTP server.

import 'dotenv/config'; // load .env before anything else

import { initQueues } from './queues.js';
import { initWorkers } from './videoWorker.js';

async function start() {
  console.log('🎬 Starting Auto Clipper Worker...');
  await initQueues();
  const worker = await initWorkers();

  // Graceful shutdown
  process.on('SIGTERM', async () => {
    console.log('SIGTERM received, closing worker...');
    await worker.close();
    process.exit(0);
  });

  console.log('✅ Worker ready and waiting for jobs');
}

start().catch(err => {
  console.error('Worker failed to start:', err);
  process.exit(1);
});