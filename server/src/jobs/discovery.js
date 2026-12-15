import { Source } from '../models/Source.js';
import { enqueue } from './runner.js';

// Enqueues collection for every active source that is due. The jobId is per time slot,
// so overlapping discovery runs cannot queue the same source twice.
export async function discover(_job, now = new Date()) {
  const due = await Source.find({ active: true, $or: [{ nextRunAt: null }, { nextRunAt: { $lte: now } }] });
  for (const s of due) {
    const slot = Math.floor(now.getTime() / (s.frequencyHours * 3600_000));
    await enqueue('data-collection', { sourceId: s.sourceId }, { jobId: `collect-${s.sourceId}-${slot}` });
  }
  return { enqueued: due.map((s) => s.sourceId) };
}
