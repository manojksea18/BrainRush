import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const userSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    username: { type: String, required: true, unique: true, trim: true, minlength: 3, maxlength: 24 },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ['player', 'admin'], default: 'player', index: true },
    xp: { type: Number, default: 0, min: 0 },
    level: { type: Number, default: 1, min: 1 },
    streak: {
      current: { type: Number, default: 0 },
      best: { type: Number, default: 0 },
      lastPlayedOn: { type: String, default: null }, // YYYY-MM-DD (UTC)
    },
    disabled: { type: Boolean, default: false },
  },
  { timestamps: true }
);

userSchema.methods.setPassword = async function (password) {
  this.passwordHash = await bcrypt.hash(password, 12);
};

userSchema.methods.checkPassword = function (password) {
  return bcrypt.compare(password, this.passwordHash);
};

userSchema.methods.toPublic = function () {
  const { _id, email, username, role, xp, level, streak, createdAt } = this;
  return { id: _id.toString(), email, username, role, xp, level, streak, createdAt };
};

export const User = mongoose.models.User || mongoose.model('User', userSchema);
