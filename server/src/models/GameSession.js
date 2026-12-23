import mongoose from 'mongoose';
import { QUESTION_TYPES } from './GeneratedQuestion.js';

const gameSessionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
    guestId: { type: String, index: true },
    mode: { type: String, enum: [...QUESTION_TYPES, 'MIXED', 'DAILY', 'UNLIMITED', 'YETI', 'DARE', 'AVALANCHE'], required: true },
    dailyDate: String, // set for today's ranked daily challenge
    practiceDate: String, // set when replaying a past daily from the archive: no XP, stats or ranking
    category: String,
    difficulty: String,
    questionIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'GeneratedQuestion' }],
    currentIndex: { type: Number, default: 0 },
    servedAt: { type: Date, default: null }, // when the current question was shown (server clock); null = not yet shown
    endsAt: Date, // Avalanche: when the whole run ends; set when the first question is shown
    stake: { type: Number, default: null }, // Triple Dare: 1-3 for the current question; null = not chosen yet
    answers: [
      {
        _id: false,
        questionId: mongoose.Schema.Types.ObjectId,
        answer: mongoose.Schema.Types.Mixed,
        correct: Boolean,
        accuracy: Number,
        timedOut: Boolean,
        elapsedMs: Number,
        stake: Number,
        points: { base: Number, speed: Number, streakBonus: Number, total: Number },
      },
    ],
    score: { type: Number, default: 0 },
    streak: { type: Number, default: 0 },
    bestStreak: { type: Number, default: 0 },
    status: { type: String, enum: ['active', 'finished', 'abandoned'], default: 'active' },
    xpEarned: { type: Number, default: 0 },
    personalBest: { type: Boolean, default: false },
    newAchievements: [{ _id: false, code: String, name: String, description: String, icon: String, xpReward: Number }],
    startedAt: { type: Date, default: Date.now },
    finishedAt: Date,
    expiresAt: { type: Date, default: () => new Date(Date.now() + 3600_000) },
  },
  { collection: 'gameSessions', timestamps: true }
);
gameSessionSchema.index({ userId: 1, status: 1, finishedAt: -1 });
gameSessionSchema.index({ status: 1, finishedAt: -1 });
gameSessionSchema.index({ startedAt: -1 });
// One daily attempt per player per day.
gameSessionSchema.index({ dailyDate: 1, userId: 1 }, { unique: true, partialFilterExpression: { dailyDate: { $exists: true }, userId: { $exists: true } } });
gameSessionSchema.index({ dailyDate: 1, guestId: 1 }, { unique: true, partialFilterExpression: { dailyDate: { $exists: true }, guestId: { $exists: true } } });
gameSessionSchema.index({ dailyDate: 1, status: 1, score: -1 });

export const GameSession = mongoose.models.GameSession || mongoose.model('GameSession', gameSessionSchema);
