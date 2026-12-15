import { Source } from '../models/Source.js';
import { RawFact } from '../models/RawFact.js';
import { VerifiedFact } from '../models/VerifiedFact.js';
import { GeneratedQuestion } from '../models/GeneratedQuestion.js';
import { enqueue } from './runner.js';

const DAY = 24 * 3600_000;

export async function refresh(_job, now = new Date()) {
  const expired = await VerifiedFact.updateMany(
    { verificationStatus: 'VERIFIED', validUntil: { $lte: now } },
    { $set: { verificationStatus: 'OUTDATED' }, $push: { verificationNotes: `Expired on ${now.toISOString().slice(0, 10)}` } }
  );

  const outdatedIds = await VerifiedFact.distinct('factId', { verificationStatus: 'OUTDATED' });
  const expiredQuestions = await GeneratedQuestion.updateMany(
    { factIds: { $in: outdatedIds }, status: { $in: ['GENERATED', 'VALIDATING', 'APPROVED'] } },
    { $set: { status: 'EXPIRED', statusReason: 'A source fact is outdated' }, $unset: { activeFingerprint: 1 } }
  );

  // Questions stuck mid-validation (e.g. AI review was down past all retries) get another pass.
  const stuck = await GeneratedQuestion.find(
    { status: { $in: ['GENERATED', 'VALIDATING'] }, updatedAt: { $lt: new Date(now - 6 * 3600_000) } },
    { _id: 1 }
  ).limit(500).lean();
  const day = now.toISOString().slice(0, 10);
  for (let i = 0; i < stuck.length; i += 50) {
    await enqueue('question-validation', { questionIds: stuck.slice(i, i + 50).map((q) => String(q._id)) }, { jobId: `revalidate-${day}-${i / 50}` });
  }

  // Pull fresh data early for sources behind outdated facts (at most once a day).
  const staleSources = await VerifiedFact.distinct('sourceReferences.sourceId', { verificationStatus: 'OUTDATED' });
  const rescheduled = await Source.updateMany(
    { sourceId: { $in: staleSources }, active: true, lastSuccessAt: { $lt: new Date(now - DAY) } },
    { $set: { nextRunAt: now } }
  );

  // Drop raw observations that left every current batch more than 90 days ago.
  const currentBatches = (await Source.find({}, { currentBatchId: 1 }).lean()).map((s) => s.currentBatchId).filter(Boolean);
  const pruned = await RawFact.deleteMany({ lastSeenAt: { $lt: new Date(now - 90 * DAY) }, batchId: { $nin: currentBatches } });

  return { expired: expired.modifiedCount, expiredQuestions: expiredQuestions.modifiedCount, revalidated: stuck.length, rescheduled: rescheduled.modifiedCount, pruned: pruned.deletedCount };
}
