import { Source } from '../models/Source.js';
import { RawFact } from '../models/RawFact.js';
import { VerifiedFact } from '../models/VerifiedFact.js';
import { GeneratedQuestion } from '../models/GeneratedQuestion.js';
import { verifyObservations } from '../knowledge/verify.js';

export async function verifyKeys(job) {
  const sources = await Source.find({ active: true, currentBatchId: { $ne: null } }).lean();
  const byId = new Map(sources.map((s) => [s.sourceId, s]));
  const current = sources.map((s) => ({ sourceId: s.sourceId, batchId: s.currentBatchId }));
  const counts = {};

  for (const { subjectKey, predicate } of job.data.keys) {
    const docs = current.length
      ? await RawFact.find({ subjectKey, predicate, stage: 'EXTRACTED', $or: current }).lean()
      : [];
    if (!docs.length) {
      if (await retireFact(`${subjectKey}|${predicate}`)) counts.UNVERIFIED = (counts.UNVERIFIED ?? 0) + 1;
      continue;
    }
    const observations = docs.map((d) => ({ ...d, reliability: byId.get(d.sourceId).reliability }));
    const subjectType = docs[0].subjectType;
    const result = verifyObservations(predicate, subjectType, observations);
    counts[result.status] = (counts[result.status] ?? 0) + 1;
    await saveFact({ subjectKey, predicate, subjectType, docs, result, byId });
  }
  return counts;
}

// No current batch of any active source reports this fact any more.
async function retireFact(factId) {
  const prev = await VerifiedFact.findOne({ factId, verificationStatus: { $ne: 'UNVERIFIED' } }, { object: 1, verificationStatus: 1 }).lean();
  if (!prev) return false;
  await VerifiedFact.updateOne({ factId }, {
    $set: { verificationStatus: 'UNVERIFIED', verificationNotes: ['No current source reports this fact any more'], lastVerifiedAt: new Date() },
    $push: { history: { $each: [{ value: prev.object, status: prev.verificationStatus, changedAt: new Date() }], $slice: -20 } },
  });
  await pullQuestions(factId, 'QUARANTINED', `Fact ${factId} is no longer reported by any current source`);
  return true;
}

const pullQuestions = (factId, status, statusReason) =>
  GeneratedQuestion.updateMany(
    { factIds: factId, status: { $in: ['GENERATED', 'VALIDATING', 'APPROVED'] } },
    { $set: { status, statusReason }, $unset: { activeFingerprint: 1 } }
  );

async function saveFact({ subjectKey, predicate, subjectType, docs, result, byId }) {
  const factId = `${subjectKey}|${predicate}`;
  const refs = result.observations.map((o) => {
    const s = byId.get(o.sourceId);
    return {
      sourceId: o.sourceId, name: s.name, url: s.url, value: o.valueLabel ?? o.value, unit: o.unit,
      observedAt: o.observedAt, license: s.license, attribution: s.attribution, rawFactId: o._id,
    };
  });
  const labelDoc = docs.find((d) => byId.get(d.sourceId).preferLabels) ?? docs[0];
  const primary = byId.get(result.observations[0]?.sourceId ?? docs[0].sourceId);
  const verified = result.status === 'VERIFIED' || result.status === 'OUTDATED';
  const isEntity = verified && typeof result.value === 'string';

  const update = {
    subjectKey, predicate, subjectType,
    subject: labelDoc.subject,
    category: labelDoc.category ?? primary.category,
    subcategory: byId.get(labelDoc.sourceId).subcategory,
    country: subjectKey.startsWith('country:') ? subjectKey.slice(8) : byId.get(labelDoc.sourceId).country,
    object: verified ? String(result.valueLabel ?? result.value) : null,
    objectId: isEntity ? result.value : null,
    numericalValue: verified && !isEntity ? result.value : null,
    unit: result.unit ?? null,
    sourceReferences: refs,
    sourceLicense: [...new Set(refs.map((r) => r.license))],
    sourceUpdatedAt: new Date(Math.max(...result.observations.map((o) => byId.get(o.sourceId).lastSuccessAt?.getTime() ?? 0))),
    collectedAt: new Date(Math.min(...docs.map((d) => d.firstSeenAt.getTime()))),
    lastVerifiedAt: new Date(),
    verificationStatus: result.status,
    verificationNotes: result.reasons,
    confidenceScore: result.confidence ?? null,
    validFrom: result.observedAt ?? null,
    validUntil: result.validUntil ?? null,
  };

  const prev = await VerifiedFact.findOne({ factId }, { object: 1, verificationStatus: 1 }).lean();
  // History records replaced values; a fact gaining its first value replaces nothing.
  const changed = prev?.object != null && (prev.object !== update.object || prev.verificationStatus !== update.verificationStatus);
  await VerifiedFact.updateOne(
    { factId },
    {
      $set: update,
      // Never silently replace: keep the previous value and status when either changes.
      ...(changed && {
        $push: { history: { $each: [{ value: prev.object, status: prev.verificationStatus, changedAt: new Date() }], $slice: -20 } },
      }),
    },
    { upsert: true }
  );

  // A question is only as good as its facts: pull it as soon as one changes.
  if (prev && prev.verificationStatus === 'VERIFIED' && changed) {
    await pullQuestions(
      factId,
      update.verificationStatus === 'OUTDATED' ? 'EXPIRED' : 'QUARANTINED',
      `Fact ${factId} is now ${update.verificationStatus}${update.object !== prev.object ? ` (was ${prev.object})` : ''}`
    );
  }
}
