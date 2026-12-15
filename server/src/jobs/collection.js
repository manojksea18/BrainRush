import { createHash } from 'node:crypto';
import { Source } from '../models/Source.js';
import { RawFact } from '../models/RawFact.js';
import { connectors } from '../knowledge/connectors/index.js';
import { enqueue } from './runner.js';

export const hashRow = (sourceId, payload) =>
  createHash('sha256').update(sourceId).update('\0').update(JSON.stringify(payload)).digest('hex');

export async function collect(job) {
  const source = await Source.findOne({ sourceId: job.data.sourceId });
  if (!source?.active) return { skipped: 'source missing or inactive' };
  const connector = connectors[source.connector];
  if (!connector) throw new Error(`Unknown connector ${source.connector}`);
  const batchId = `${source.sourceId}-${job.id}`;

  try {
    const rows = await connector.fetchRows(source.params);
    // Guard against partial upstream responses replacing a good batch.
    if (!rows.length || (source.lastRowCount && rows.length < source.lastRowCount * 0.5)) {
      throw new Error(`Suspicious response: ${rows.length} rows (previous ${source.lastRowCount ?? 0})`);
    }
    const now = new Date();
    let inserted = 0;
    for (let i = 0; i < rows.length; i += 1000) {
      const ops = rows.slice(i, i + 1000).map((payload) => ({
        updateOne: {
          filter: { hash: hashRow(source.sourceId, payload) },
          update: {
            $set: { batchId, lastSeenAt: now },
            $setOnInsert: { sourceId: source.sourceId, payload, stage: 'RAW', firstSeenAt: now },
          },
          upsert: true,
        },
      }));
      inserted += (await RawFact.bulkWrite(ops, { ordered: false })).upsertedCount;
    }
    Object.assign(source, {
      currentBatchId: batchId,
      lastRowCount: rows.length,
      lastSuccessAt: now,
      lastError: null,
      nextRunAt: new Date(now.getTime() + source.frequencyHours * 3600_000),
    });
    await source.save();
    await enqueue('fact-extraction', { sourceId: source.sourceId, batchId }, { jobId: `extract-${batchId}` });
    return { batchId, rows: rows.length, inserted };
  } catch (err) {
    source.lastFailureAt = new Date();
    source.lastError = err.message;
    await source.save();
    throw err;
  }
}
