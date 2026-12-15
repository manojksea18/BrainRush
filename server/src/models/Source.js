import mongoose from 'mongoose';

const sourceSchema = new mongoose.Schema(
  {
    sourceId: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    url: { type: String, required: true },
    type: { type: String, enum: ['api', 'sparql', 'dataset', 'html'], required: true },
    apiEndpoint: String,
    connector: { type: String, required: true }, // key in knowledge/connectors
    params: { type: mongoose.Schema.Types.Mixed, default: {} },
    category: { type: String, required: true },
    subcategory: String,
    subjectType: { type: String, required: true },
    country: String,
    reliability: { type: String, enum: ['official', 'high', 'medium', 'low'], required: true },
    preferLabels: { type: Boolean, default: false },
    license: { type: String, required: true },
    attribution: { type: String, required: true },
    // Admin-editable (never overwritten by syncSources):
    active: { type: Boolean, default: true },
    frequencyHours: { type: Number, default: 168, min: 1 },
    // Pipeline state:
    nextRunAt: { type: Date, default: null },
    lastSuccessAt: Date,
    lastFailureAt: Date,
    lastError: String,
    currentBatchId: String,
    lastRowCount: Number,
  },
  { timestamps: true }
);
sourceSchema.index({ active: 1, nextRunAt: 1 });

export const Source = mongoose.models.Source || mongoose.model('Source', sourceSchema);
