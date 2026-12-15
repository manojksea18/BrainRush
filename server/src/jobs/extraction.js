import { Source } from '../models/Source.js';
import { RawFact } from '../models/RawFact.js';
import { VerifiedFact } from '../models/VerifiedFact.js';
import { connectors } from '../knowledge/connectors/index.js';
import { enqueue } from './runner.js';

const CHUNK = 200;

export async function extractBatch(job) {
  const { sourceId, batchId } = job.data;
  const source = await Source.findOne({ sourceId }).lean();
  if (!source) return { skipped: 'source missing' };
  const connector = connectors[source.connector];

  let extracted = 0, rejected = 0, ops = [];
  const flush = async () => { if (ops.length) await RawFact.bulkWrite(ops, { ordered: false }); ops = []; };

  // Only new rows; rows already extracted in an earlier batch are unchanged by definition (same hash).
  for await (const raw of RawFact.find({ sourceId, batchId, stage: 'RAW' }).lean().cursor()) {
    let set;
    try {
      set = { stage: 'EXTRACTED', category: source.category, ...connector.extract(raw.payload, source) };
      extracted++;
    } catch (err) {
      set = { stage: 'REJECTED', rejectReason: err.message };
      rejected++;
    }
    ops.push({ updateOne: { filter: { _id: raw._id }, update: { $set: set } } });
    if (ops.length >= 1000) await flush();
  }
  await flush();

  // Re-verify every key in the current batch: verification is cheap, deterministic and offline.
  const keys = (
    await RawFact.aggregate([
      { $match: { sourceId, batchId, stage: 'EXTRACTED' } },
      { $group: { _id: { subjectKey: '$subjectKey', predicate: '$predicate' } } },
      { $sort: { _id: 1 } },
    ])
  ).map((g) => g._id);
  // Facts this source used to back but no longer returns are re-verified too, so they can be retired.
  const inBatch = new Set(keys.map((k) => `${k.subjectKey}|${k.predicate}`));
  for (const f of await VerifiedFact.find({ 'sourceReferences.sourceId': sourceId }, { factId: 1, subjectKey: 1, predicate: 1 }).lean()) {
    if (!inBatch.has(f.factId)) keys.push({ subjectKey: f.subjectKey, predicate: f.predicate });
  }
  for (let i = 0; i < keys.length; i += CHUNK) {
    await enqueue('fact-verification', { keys: keys.slice(i, i + CHUNK) }, { jobId: `verify-${batchId}-${i / CHUNK}` });
  }
  return { extracted, rejected, keys: keys.length };
}
