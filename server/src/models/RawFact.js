import mongoose from 'mongoose';

// One observation from one source. Different sources' observations are never merged here.
const rawFactSchema = new mongoose.Schema(
  {
    hash: { type: String, required: true, unique: true }, // sha256(sourceId + payload): makes collection idempotent
    sourceId: { type: String, required: true },
    batchId: { type: String, required: true },
    payload: { type: mongoose.Schema.Types.Mixed, required: true },
    stage: { type: String, enum: ['RAW', 'EXTRACTED', 'REJECTED'], default: 'RAW' },
    rejectReason: String,
    subjectKey: String,
    subject: String,
    subjectType: String,
    predicate: String,
    value: mongoose.Schema.Types.Mixed, // number, or entity id for entity-valued predicates
    valueLabel: String,
    unit: String,
    observedAt: Date,
    category: String,
    firstSeenAt: Date,
    lastSeenAt: Date,
  },
  { collection: 'rawFacts' }
);
rawFactSchema.index({ sourceId: 1, batchId: 1, stage: 1 });
rawFactSchema.index({ subjectKey: 1, predicate: 1, stage: 1 });
rawFactSchema.index({ lastSeenAt: 1 });

export const RawFact = mongoose.models.RawFact || mongoose.model('RawFact', rawFactSchema);
