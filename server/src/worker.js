import { Worker } from 'bullmq';
import { config } from './config.js';
import { connectDb, disconnectDb } from './db.js';
import { QUEUES, createQueue, redisConnection } from './queues.js';
import { processors } from './jobs/index.js';
import { setEnqueue } from './jobs/runner.js';
import { syncSources } from './knowledge/sources.js';
import { JobLog } from './models/JobLog.js';

await connectDb(config.MONGODB_URI);
await syncSources();
const connection = redisConnection(config.REDIS_URL);

const queues = Object.fromEntries(QUEUES.map((name) => [name, createQueue(name, connection)]));
setEnqueue((queue, data, opts) => queues[queue].add(queue, data, opts));

await queues['source-discovery'].upsertJobScheduler('discover-every-10m', { every: 10 * 60_000 }, { name: 'discover' });
await queues['data-refresh'].upsertJobScheduler('refresh-daily', { pattern: '0 3 * * *' }, { name: 'refresh' });
await queues['question-generation'].upsertJobScheduler('generate-hourly', { pattern: '15 * * * *' }, { name: 'generate' });

// Be polite to external APIs: one collection at a time, at most one start per 5 s.
const workerOptions = {
  'data-collection': { concurrency: 1, limiter: { max: 1, duration: 5000 } },
  'fact-verification': { concurrency: 4 },
  'question-generation': { concurrency: 1 }, // one run at a time keeps fingerprints and AI spend predictable
};

const log = (queue, job, status, extra) =>
  JobLog.create({
    queue, jobId: job?.id, name: job?.name, status,
    attempt: job?.attemptsMade, finalAttempt: status === 'completed' || job?.attemptsMade >= (job?.opts.attempts ?? 1),
    durationMs: job?.finishedOn && job?.processedOn ? job.finishedOn - job.processedOn : undefined,
    data: job?.data, ...extra,
  }).catch((err) => console.error('job log failed:', err.message));

const workers = QUEUES.filter((q) => processors[q]).map((name) => {
  const w = new Worker(name, processors[name], { connection, concurrency: 2, ...workerOptions[name] });
  w.on('completed', (job, result) => log(name, job, 'completed', { result }));
  w.on('failed', (job, err) => {
    console.error(`[${name}] job ${job?.id} failed (attempt ${job?.attemptsMade}):`, err.message);
    log(name, job, 'failed', { error: err.message });
  });
  w.on('error', (err) => console.error(`[${name}] worker error:`, err.message));
  return w;
});

console.log(`Worker started: ${workers.map((w) => w.name).join(', ')}`);

const shutdown = async (signal) => {
  console.log(`${signal} received, draining workers`);
  await Promise.all(workers.map((w) => w.close()));
  await Promise.all(Object.values(queues).map((q) => q.close()));
  await disconnectDb();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
