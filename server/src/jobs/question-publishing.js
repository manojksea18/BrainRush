import { GeneratedQuestion } from '../models/GeneratedQuestion.js';
import { VerifiedFact } from '../models/VerifiedFact.js';

// Last gate before players see a question: every fact must still be VERIFIED and unexpired.
export async function publishQuestions(job) {
  const questions = await GeneratedQuestion.find({ _id: { $in: job.data.questionIds }, status: 'VALIDATING' }).lean();
  const now = new Date();
  let published = 0, quarantined = 0;
  for (const q of questions) {
    const live = await VerifiedFact.countDocuments({
      factId: { $in: q.factIds }, verificationStatus: 'VERIFIED',
      $or: [{ validUntil: null }, { validUntil: { $gt: now } }],
    });
    if (live === q.factIds.length) {
      await GeneratedQuestion.updateOne({ _id: q._id, status: 'VALIDATING' }, { $set: { status: 'APPROVED', publishedAt: now } });
      published++;
    } else {
      await GeneratedQuestion.updateOne({ _id: q._id }, { $set: { status: 'QUARANTINED', statusReason: 'A source fact changed before publishing' }, $unset: { activeFingerprint: 1 } });
      quarantined++;
    }
  }
  return { published, quarantined };
}
