import mongoose from 'mongoose';

const achievementSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true }, // matches a rule in game/achievements.js
    name: { type: String, required: true },
    description: { type: String, required: true },
    icon: { type: String, default: 'award' }, // lucide icon name
    xpReward: { type: Number, default: 0, min: 0 },
    active: { type: Boolean, default: true },
    order: { type: Number, default: 0 },
  },
  { collection: 'achievements', timestamps: true }
);
export const Achievement = mongoose.models.Achievement || mongoose.model('Achievement', achievementSchema);

const userAchievementSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    code: { type: String, required: true },
    sessionId: mongoose.Schema.Types.ObjectId,
    unlockedAt: { type: Date, default: Date.now },
  },
  { collection: 'userAchievements' }
);
userAchievementSchema.index({ userId: 1, code: 1 }, { unique: true }); // each unlocks once
export const UserAchievement = mongoose.models.UserAchievement || mongoose.model('UserAchievement', userAchievementSchema);
