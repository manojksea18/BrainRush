import mongoose from 'mongoose';

const questionAttemptSchema = new mongoose.Schema(
  {
    sessionId: { type: mongoose.Schema.Types.ObjectId, required: true },
    userId: mongoose.Schema.Types.ObjectId,
    guestId: String,
    questionId: { type: mongoose.Schema.Types.ObjectId, required: true },
    type: String,
    category: String,
    difficulty: String,
    correct: Boolean,
    accuracy: Number,
    points: Number,
    elapsedMs: Number,
    timedOut: Boolean,
  },
  { collection: 'questionAttempts', timestamps: { createdAt: true, updatedAt: false } }
);
// One attempt per question per session: a second insert fails, blocking replays.
questionAttemptSchema.index({ sessionId: 1, questionId: 1 }, { unique: true });
questionAttemptSchema.index({ userId: 1, createdAt: -1 });
questionAttemptSchema.index({ guestId: 1, createdAt: -1 });

export const QuestionAttempt = mongoose.models.QuestionAttempt || mongoose.model('QuestionAttempt', questionAttemptSchema);
