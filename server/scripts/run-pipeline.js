// Runs collection -> extraction -> verification once, in-process, without Redis.
// Usage: npm run pipeline [-- <sourceId> ...]
import { randomUUID } from 'node:crypto';
import { connectDb, disconnectDb } from '../src/db.js';
import { Source } from '../src/models/Source.js';
import { VerifiedFact } from '../src/models/VerifiedFact.js';
import { syncSources } from '../src/knowledge/sources.js';
import { useInlineQueue } from '../src/jobs/inline.js';
import { collect } from '../src/jobs/collection.js';

await connectDb(process.env.MONGODB_URI);
await syncSources();
useInlineQueue();

const only = process.argv.slice(2);
const sources = await Source.find({ active: true, ...(only.length && { sourceId: { $in: only } }) });
let failed = 0;
for (const s of sources) {
  const started = Date.now();
  try {
    const r = await collect({ id: `manual-${randomUUID().slice(0, 8)}`, data: { sourceId: s.sourceId } });
    console.log(`✓ ${s.sourceId}: ${r.rows} rows, ${r.inserted} new (${((Date.now() - started) / 1000).toFixed(1)}s)`);
  } catch (err) {
    failed++;
    console.error(`✗ ${s.sourceId}: ${err.message}`);
  }
}

const summary = await VerifiedFact.aggregate([
  { $group: { _id: { category: '$category', predicate: '$predicate', status: '$verificationStatus' }, n: { $sum: 1 } } },
  { $sort: { '_id.category': 1, '_id.predicate': 1, '_id.status': 1 } },
]);
console.table(summary.map(({ _id, n }) => ({ ..._id, facts: n })));
await disconnectDb();
process.exit(failed ? 1 : 0);
