import mongoose from 'mongoose';

export const QUESTION_STATUSES = ['GENERATED', 'VALIDATING', 'APPROVED', 'REJECTED', 'EXPIRED', 'QUARANTINED'];
export const QUESTION_TYPES = ['MULTIPLE_CHOICE', 'HIGHER_LOWER', 'TRUE_FALSE', 'RANKING', 'ESTIMATION'];

const questionSchema = new mongoose.Schema(
  {
    type: { type: String, enum: QUESTION_TYPES, required: true },
    category: { type: String, required: true },
    subcategory: String,
    subjectType: { type: String, required: true },
    predicate: { type: String, required: true },
    difficulty: { type: String, enum: ['easy', 'medium', 'hard', 'expert'], required: true },
    // Machine-readable description of what is asked; answers are re-derived from it.
    spec: { type: mongoose.Schema.Types.Mixed, required: true },
    prompt: { type: String, required: true },
    options: [{ _id: false, id: String, label: String }],
    answer: { type: mongoose.Schema.Types.Mixed, required: true }, // never sent to players
    unit: String,
    explanation: { type: String, required: true },
    funFact: String,
    factIds: { type: [String], required: true },
    factSnapshot: [{ _id: false, factId: String, subject: String, value: mongoose.Schema.Types.Mixed, unit: String, observedAt: Date }],
    sourceUrls: [String],
    attribution: [String],
    fingerprint: { type: String, required: true, index: true },
    // Set while the question is live or pending; unique so the same question can't exist twice.
    activeFingerprint: { type: String, unique: true, sparse: true },
    wording: { type: String, enum: ['ai', 'template'], required: true },
    ai: { model: String, inputTokens: Number, outputTokens: Number },
    status: { type: String, enum: QUESTION_STATUSES, default: 'GENERATED' },
    statusReason: String,
    checks: [{ _id: false, name: String, ok: Boolean, detail: String }],
    generatedAt: { type: Date, default: Date.now },
    lastValidatedAt: Date,
    publishedAt: Date,
  },
  { collection: 'generatedQuestions', timestamps: true }
);
questionSchema.index({ status: 1, category: 1, type: 1, difficulty: 1 });
questionSchema.index({ factIds: 1, status: 1 });
questionSchema.index({ subjectType: 1, predicate: 1, type: 1, status: 1 });

export const GeneratedQuestion = mongoose.models.GeneratedQuestion || mongoose.model('GeneratedQuestion', questionSchema);
