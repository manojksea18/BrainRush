import mongoose from 'mongoose';

const jobLogSchema = new mongoose.Schema(
  {
    queue: { type: String, required: true },
    jobId: String,
    name: String,
    status: { type: String, enum: ['completed', 'failed'], required: true },
    attempt: Number,
    finalAttempt: Boolean,
    durationMs: Number,
    data: mongoose.Schema.Types.Mixed,
    result: mongoose.Schema.Types.Mixed,
    error: String,
    createdAt: { type: Date, default: Date.now, expires: 30 * 24 * 3600 },
  },
  { collection: 'backgroundJobLogs' }
);
jobLogSchema.index({ queue: 1, status: 1, createdAt: -1 });

export const JobLog = mongoose.models.JobLog || mongoose.model('JobLog', jobLogSchema);
