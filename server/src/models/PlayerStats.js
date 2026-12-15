import mongoose from 'mongoose';

// Counters keyed by name, e.g. domains.geography, categories.nepal, modes.RANKING.
const bucket = { _id: false, games: Number, answered: Number, correct: Number, score: Number, bestScore: Number };

const playerStatsSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    overall: { type: bucket, default: {} },
    domains: { type: Map, of: new mongoose.Schema(bucket, { _id: false }), default: {} },
    categories: { type: Map, of: new mongoose.Schema(bucket, { _id: false }), default: {} },
    modes: { type: Map, of: new mongoose.Schema(bucket, { _id: false }), default: {} },
    bestAnswerStreak: { type: Number, default: 0 },
  },
  { collection: 'playerStats', timestamps: true }
);
playerStatsSchema.index({ 'overall.score': -1 });

export const PlayerStats = mongoose.models.PlayerStats || mongoose.model('PlayerStats', playerStatsSchema);
