import { Queue } from 'bullmq';

export const QUEUES = [
  'source-discovery',
  'data-collection',
  'fact-extraction',
  'fact-verification',
  'question-generation',
  'question-validation',
  'question-publishing',
  'data-refresh',
];

// BullMQ needs maxRetriesPerRequest: null on worker connections.
export function redisConnection(url) {
  const u = new URL(url);
  return {
    host: u.hostname,
    port: Number(u.port) || 6379,
    username: u.username || undefined,
    password: u.password ? decodeURIComponent(u.password) : undefined,
    tls: u.protocol === 'rediss:' ? {} : undefined,
    maxRetriesPerRequest: null,
  };
}

export const defaultJobOptions = {
  attempts: 5,
  backoff: { type: 'exponential', delay: 30_000 },
  removeOnComplete: { age: 7 * 24 * 3600, count: 1000 },
  removeOnFail: { age: 30 * 24 * 3600 },
};

export const createQueue = (name, connection) => new Queue(name, { connection, defaultJobOptions });
