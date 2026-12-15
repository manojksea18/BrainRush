import mongoose from 'mongoose';

export const FACT_STATUSES = ['VERIFIED', 'CONFLICTING', 'AMBIGUOUS', 'UNVERIFIED', 'OUTDATED'];

const verifiedFactSchema = new mongoose.Schema(
  {
    factId: { type: String, required: true, unique: true }, // `${subjectKey}|${predicate}`
    subjectKey: { type: String, required: true },
    subject: { type: String, required: true },
    subjectType: { type: String, required: true },
    predicate: { type: String, required: true },
    object: String, // display value
    objectId: String, // entity id for entity-valued predicates
    numericalValue: Number,
    unit: String,
    category: { type: String, required: true },
    subcategory: String,
    country: String,
    sourceReferences: [
      {
        _id: false,
        sourceId: String,
        name: String,
        url: String,
        value: mongoose.Schema.Types.Mixed,
        unit: String,
        observedAt: Date,
        license: String,
        attribution: String,
        rawFactId: mongoose.Schema.Types.ObjectId,
      },
    ],
    sourceLicense: [String],
    sourceUpdatedAt: Date,
    collectedAt: Date,
    lastVerifiedAt: Date,
    verificationStatus: { type: String, enum: FACT_STATUSES, required: true },
    verificationNotes: [String],
    confidenceScore: { type: Number, min: 0, max: 1 }, // informational only, never proof of truth
    validFrom: Date,
    validUntil: Date,
    history: [{ _id: false, value: mongoose.Schema.Types.Mixed, status: String, changedAt: Date }],
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { collection: 'verifiedFacts', timestamps: true }
);
verifiedFactSchema.index({ verificationStatus: 1, category: 1 });
verifiedFactSchema.index({ subjectType: 1, predicate: 1, verificationStatus: 1 });
verifiedFactSchema.index({ verificationStatus: 1, validUntil: 1 });

export const VerifiedFact = mongoose.models.VerifiedFact || mongoose.model('VerifiedFact', verifiedFactSchema);
