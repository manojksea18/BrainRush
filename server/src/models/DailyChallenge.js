import mongoose from 'mongoose';

const dailyChallengeSchema = new mongoose.Schema(
  {
    date: { type: String, required: true, unique: true }, // YYYY-MM-DD (UTC)
    questionIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'GeneratedQuestion' }],
  },
  { collection: 'dailyChallenges', timestamps: true }
);
export const DailyChallenge = mongoose.models.DailyChallenge || mongoose.model('DailyChallenge', dailyChallengeSchema);
