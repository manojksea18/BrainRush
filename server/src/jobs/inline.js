import { randomUUID } from 'node:crypto';
import { processors } from './index.js';
import { setEnqueue } from './runner.js';

// Runs enqueued jobs immediately in-process (no Redis). Used by scripts and tests.
export function useInlineQueue() {
  const seen = new Set();
  setEnqueue(async (queue, data, opts = {}) => {
    if (opts.jobId && seen.has(opts.jobId)) return; // same dedupe semantics as BullMQ jobId
    if (opts.jobId) seen.add(opts.jobId);
    await processors[queue]({ id: opts.jobId ?? randomUUID(), name: queue, data });
  });
}
