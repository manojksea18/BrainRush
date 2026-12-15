import { getSetting } from '../models/SystemSetting.js';

// Admin-overridable via systemSettings { key: 'questionGeneration' }.
export const generationSettings = () =>
  getSetting('questionGeneration', {
    targetPerBucket: 30, // approved+pending questions wanted per (subjectType, predicate, type)
    maxPerRun: 60, // cap on new questions per generation job (cost control)
    batchSize: 10, // questions per OpenAI request
    model: process.env.OPENAI_MODEL || null,
    reviewModel: process.env.OPENAI_REVIEW_MODEL || null, // null = same as model
    aiReview: true,
    maxFactAgeDays: 60, // facts must have been re-verified this recently
    puzzles: true, // computed maths, logic, visual and estimation puzzles
  });
