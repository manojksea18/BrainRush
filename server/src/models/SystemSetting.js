import mongoose from 'mongoose';

const systemSettingSchema = new mongoose.Schema(
  { key: { type: String, required: true, unique: true }, value: mongoose.Schema.Types.Mixed },
  { collection: 'systemSettings', timestamps: true }
);
export const SystemSetting = mongoose.models.SystemSetting || mongoose.model('SystemSetting', systemSettingSchema);

// Stored values override defaults key by key, so new defaults reach old installs.
export async function getSetting(key, defaults) {
  const doc = await SystemSetting.findOne({ key }).lean();
  return { ...defaults, ...doc?.value };
}
